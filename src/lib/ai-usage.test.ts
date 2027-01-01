import { describe, expect, it } from "vitest";
import { featureState, summarizeAiUsage, type AiUsageRow } from "./ai-usage";
import { AI_MONTHLY_LIMITS } from "./ai-plan.ts";

const row = (r: Partial<AiUsageRow>): AiUsageRow => ({
  feature: "plant_identification",
  model: "gemini-a",
  status: "succeeded",
  calls: 1,
  input_tokens: 0,
  output_tokens: 0,
  thinking_tokens: 0,
  total_tokens: 0,
  ...r,
});

const LIMIT = AI_MONTHLY_LIMITS.beta.plant_identification;
const now = new Date("2026-12-11T12:00:00Z");

describe("summarizeAiUsage", () => {
  it("shows the full allowance when nothing is used", () => {
    const s = summarizeAiUsage([], "beta", now);
    const a = s.features.find((f) => f.feature === "plant_identification")!;
    expect(a).toMatchObject({ used: 0, limit: LIMIT, remaining: LIMIT, state: "ok" });
    expect(s.models).toEqual([]);
    expect(s.resetsAt.toISOString()).toBe("2027-01-01T00:00:00.000Z");
  });

  it("counts succeeded and in-flight calls, never failed ones", () => {
    const s = summarizeAiUsage(
      [
        row({ calls: 10 }),
        row({ status: "reserved", model: null, calls: 1 }),
        row({ status: "failed", calls: 7 }),
      ],
      "beta",
      now,
    );
    expect(s.features.find((f) => f.feature === "plant_identification")!.used).toBe(11);
  });

  it("is low when nearly used up, and limit_reached when used up", () => {
    const nearly = summarizeAiUsage([row({ calls: LIMIT - 1 })], "beta", now);
    expect(nearly.features[0]!.state).toBe("low");
    const used = summarizeAiUsage([row({ calls: LIMIT })], "beta", now);
    expect(used.features[0]).toMatchObject({ state: "limit_reached", remaining: 0 });
  });

  it("shows every feature used up", () => {
    const s = summarizeAiUsage(
      Object.entries(AI_MONTHLY_LIMITS.beta).map(([feature, limit]) =>
        row({ feature, calls: limit }),
      ),
      "beta",
      now,
    );
    expect(s.features.every((f) => f.state === "limit_reached")).toBe(true);
  });

  it("sums tokens per model from successful calls, with tokens that differ between models", () => {
    const s = summarizeAiUsage(
      [
        row({
          model: "gemini-a",
          calls: 2,
          input_tokens: 1600,
          output_tokens: 200,
          total_tokens: 1800,
        }),
        row({
          feature: "plant_diagnosis",
          model: "gemini-a",
          input_tokens: 500,
          output_tokens: 100,
          thinking_tokens: 40,
          total_tokens: 640,
        }),
        row({ model: "claude-b", input_tokens: 3000, output_tokens: 400, total_tokens: 3400 }),
        row({ status: "failed", model: "claude-b", input_tokens: 999, total_tokens: 999 }),
      ],
      "beta",
      now,
    );
    expect(s.models).toEqual([
      {
        model: "claude-b",
        calls: 1,
        inputTokens: 3000,
        outputTokens: 400,
        thinkingTokens: 0,
        totalTokens: 3400,
      },
      {
        model: "gemini-a",
        calls: 3,
        inputTokens: 2100,
        outputTokens: 300,
        thinkingTokens: 40,
        totalTokens: 2440,
      },
    ]);
    expect(s.totals.totalTokens).toBe(5840);
  });
});

describe("featureState", () => {
  it("knows a feature outside the plan", () => {
    expect(featureState(0, 0)).toBe("not_in_plan");
    expect(featureState(1, 8)).toBe("ok");
    expect(featureState(7, 8)).toBe("low");
  });
});
