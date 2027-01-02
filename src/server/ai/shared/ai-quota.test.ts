import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  AI_FEATURES,
  AI_GLOBAL_MONTHLY_CALL_LIMIT_DEFAULT,
  AI_MONTHLY_LIMITS,
  aiPeriodReset,
  aiPeriodStart,
  resolveAiPlan,
} from "@/lib/ai-plan";
import { globalLimitFromEnv, reserveAiCall } from "./ai-quota.ts";

const USER = "00000000-0000-0000-0000-000000000001";

// A fake service-role client: reserve_ai_call answers `rpcResult`, updates are recorded.
function fakeAdmin(rpcResult: unknown, opts: { rpcError?: boolean; throws?: boolean } = {}) {
  const updates: Record<string, unknown>[] = [];
  const rpc = vi.fn(async (_fn: string, _args?: Record<string, unknown>) => {
    if (opts.throws) throw new Error("network");
    if (opts.rpcError) return { data: null, error: { message: "boom" } };
    return { data: rpcResult, error: null };
  });
  const admin = {
    rpc,
    from: () => ({
      update: (row: Record<string, unknown>) => {
        updates.push(row);
        const chain = {
          eq: () => chain,
          then: (r: (v: { error: null }) => void) => r({ error: null }),
        };
        return chain;
      },
    }),
  };
  return { admin, rpc, updates };
}

describe("ai plan", () => {
  it("has a limit for every feature, and nothing is unlimited", () => {
    for (const plan of Object.values(AI_MONTHLY_LIMITS))
      for (const f of AI_FEATURES) {
        expect(Number.isInteger(plan[f]), f).toBe(true);
        expect(plan[f]).toBeGreaterThanOrEqual(0);
        expect(plan[f]).toBeLessThan(10_000);
      }
    expect(AI_GLOBAL_MONTHLY_CALL_LIMIT_DEFAULT).toBeGreaterThan(0);
  });

  it("runs per calendar month in UTC", () => {
    const now = new Date("2026-12-31T23:30:00Z");
    expect(aiPeriodStart(now).toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect(aiPeriodReset(now).toISOString()).toBe("2027-01-01T00:00:00.000Z");
    // A new month starts a new allowance.
    expect(aiPeriodStart(new Date("2027-01-01T00:00:00Z")).toISOString()).toBe(
      "2027-01-01T00:00:00.000Z",
    );
  });

  it("reads the global budget from the environment, with a safe default", () => {
    expect(globalLimitFromEnv("500")).toBe(500);
    for (const v of [undefined, "", "0", "-3", "abc"])
      expect(globalLimitFromEnv(v)).toBe(AI_GLOBAL_MONTHLY_CALL_LIMIT_DEFAULT);
  });
});

describe("reserveAiCall", () => {
  it("reserves with the plan's limit and the global budget, then records success", async () => {
    const { admin, rpc, updates } = fakeAdmin({ result: "ok", used: 3, limit: 300 });
    const r = await reserveAiCall(admin, {
      userId: USER,
      feature: "plant_identification",
      globalLimit: 99,
    });
    expect(r.ok).toBe(true);
    expect(rpc).toHaveBeenCalledWith(
      "reserve_ai_call",
      expect.objectContaining({
        p_user_id: USER,
        p_feature: "plant_identification",
        p_plan: "beta",
        p_limit: AI_MONTHLY_LIMITS.beta.plant_identification,
        p_global_limit: 99,
      }),
    );
    if (!r.ok) return;
    expect(r.ticket.used).toBe(3);
    await r.ticket.succeed({
      model: "gemini-x",
      inputTokens: 1000,
      outputTokens: 200,
      thinkingTokens: 50,
    });
    expect(updates).toHaveLength(1);
    expect(updates[0]).toMatchObject({
      status: "succeeded",
      model: "gemini-x",
      input_tokens: 1000,
      output_tokens: 200,
      thinking_tokens: 50,
      total_tokens: 1250,
      attempts: 1,
      error_reason: null,
    });
  });

  it("records a failure without counting it, and finishes a call only once", async () => {
    const { admin, updates } = fakeAdmin({ result: "ok", used: 1, limit: 300 });
    const r = await reserveAiCall(admin, { userId: USER, feature: "plant_diagnosis" });
    if (!r.ok) throw new Error("expected ok");
    await r.ticket.fail("timeout");
    await r.ticket.succeed({ inputTokens: 1 });
    expect(updates).toHaveLength(1);
    expect(updates[0]).toMatchObject({ status: "failed", error_reason: "timeout" });
  });

  it("keeps the model's own token counts, which differ between models", async () => {
    const { admin, updates } = fakeAdmin({ result: "ok", used: 1, limit: 300 });
    const a = await reserveAiCall(admin, { userId: USER, feature: "plant_identification" });
    const b = await reserveAiCall(admin, { userId: USER, feature: "plant_identification" });
    if (!a.ok || !b.ok) throw new Error("expected ok");
    await a.ticket.succeed({
      model: "gemini-a",
      inputTokens: 800,
      outputTokens: 100,
      totalTokens: 950,
    });
    await b.ticket.succeed({ model: "claude-b", inputTokens: 1500, outputTokens: 300 });
    expect(updates.map((u) => [u.model, u.total_tokens])).toEqual([
      ["gemini-a", 950],
      ["claude-b", 1800],
    ]);
  });

  it("answers limit reached with the reset date when the allowance is used up", async () => {
    const limit = AI_MONTHLY_LIMITS.beta.plant_identification;
    const { admin } = fakeAdmin({ result: "used_up", used: limit, limit });
    const now = new Date("2026-12-11T10:00:00Z");
    const r = await reserveAiCall(admin, { userId: USER, feature: "plant_identification", now });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.status).toBe(429);
    expect(r.body).toMatchObject({
      code: "ai_limit_reached",
      counted: false,
      used: limit,
      limit,
      resetsAt: "2027-01-01T00:00:00.000Z",
    });
    expect(r.body.error).toContain("De fylls på 1 januari. Inget har räknats");
  });

  it("fails closed when the global budget is used up, the ledger is unreadable or a key is missing", async () => {
    for (const admin of [
      fakeAdmin({ result: "global_budget" }).admin,
      fakeAdmin(null, { rpcError: true }).admin,
      fakeAdmin(null, { throws: true }).admin,
      fakeAdmin({ result: "duplicate" }).admin,
      null,
    ]) {
      const r = await reserveAiCall(admin, { userId: USER, feature: "plant_diagnosis" });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.body).toMatchObject({ code: "ai_unavailable", counted: false });
    }
  });

  it("refuses a feature that is not in the plan without asking the database", async () => {
    const { admin, rpc } = fakeAdmin({ result: "ok" });
    const original = AI_MONTHLY_LIMITS.beta.plant_diagnosis;
    AI_MONTHLY_LIMITS.beta.plant_diagnosis = 0;
    try {
      const r = await reserveAiCall(admin, { userId: USER, feature: "plant_diagnosis" });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.body.code).toBe("ai_not_in_plan");
      expect(rpc).not.toHaveBeenCalledWith("reserve_ai_call", expect.anything());
    } finally {
      AI_MONTHLY_LIMITS.beta.plant_diagnosis = original;
    }
  });

  it("follows the plan function: the allowance is the one the plan has", async () => {
    const original = AI_MONTHLY_LIMITS.beta.plant_diagnosis;
    AI_MONTHLY_LIMITS.beta.plant_diagnosis = 7;
    try {
      const { admin, rpc } = fakeAdmin({ result: "ok", used: 1 });
      await reserveAiCall(admin, { userId: USER, feature: "plant_diagnosis" });
      expect(rpc).toHaveBeenCalledWith(
        "reserve_ai_call",
        expect.objectContaining({ p_plan: resolveAiPlan(), p_limit: 7 }),
      );
    } finally {
      AI_MONTHLY_LIMITS.beta.plant_diagnosis = original;
    }
  });
});

describe("ai usage ledger migration", () => {
  const sql = readFileSync(
    join(__dirname, "../../../../supabase/migrations/20270101190000_ai_usage_ledger.sql"),
    "utf8",
  ).replace(/--.*$/gm, "");

  it("keeps the ledger server-only", () => {
    expect(sql).toMatch(/alter table plant_care\.ai_usage enable row level security/);
    expect(sql).toMatch(/revoke all on plant_care\.ai_usage from public, anon, authenticated/);
    expect(sql).toMatch(
      /revoke all on function plant_care\.reserve_ai_call[\s\S]*?from public, anon, authenticated/,
    );
    expect(sql).not.toMatch(
      /grant execute on function plant_care\.reserve_ai_call[^;]*authenticated/,
    );
  });

  it("reserves under a lock, counts only reserved and succeeded calls, and refuses duplicates", () => {
    expect(sql).toMatch(/pg_advisory_xact_lock/);
    expect(sql).toMatch(/status in \('reserved', 'succeeded'\)/);
    expect(sql).toMatch(/'duplicate'/);
    expect(sql).toMatch(/interval '5 minutes'/);
    expect(sql).toMatch(/date_trunc\('month', v_now, 'UTC'\)/);
  });

  it("counts every request sent in the app-wide budget, but not failed calls for the user", () => {
    const global = /select coalesce\(sum[\s\S]*?;/.exec(sql)?.[0] ?? "";
    expect(global).toMatch(/sum\(coalesce\(attempts, 1\)\)/);
    expect(global).toMatch(/error_reason is distinct from 'missing_api_key'/);
    expect(global).not.toMatch(/status/);
    const user = /select count\(\*\) into v_used[\s\S]*?;/.exec(sql)?.[0] ?? "";
    expect(user).toMatch(/status in \('reserved', 'succeeded'\)/);
    expect(sql).toMatch(/revoke all on function[\s\S]*?from public, anon, authenticated/);
  });

  it("lets a user read only their own totals", () => {
    expect(sql).toMatch(/where u\.user_id = \(select auth\.uid\(\)\)/);
  });

  it("stores no prompt, answer or provider text", () => {
    const table =
      /create table if not exists plant_care\.ai_usage \(([\s\S]*?)\n\);/.exec(sql)?.[1] ?? "";
    expect(table).not.toMatch(/prompt|response|answer|image|message/);
  });
});
