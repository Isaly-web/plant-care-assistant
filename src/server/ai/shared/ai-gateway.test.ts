import { describe, expect, it, vi } from "vitest";
import {
  AI_RETRY_DELAY_MS,
  AI_RETRY_MAX_FIRST_ATTEMPT_MS,
  isRetryableError,
  openAiCall,
  type AiGatewayDeps,
} from "./ai-gateway.ts";
import { GEMINI_DEFAULT_MODEL, aiModelChoice } from "./ai-models.ts";
import { AI_MODEL_PRICES, aiModelPrice, estimateAiCostUsd } from "@isaly/app-foundation/ai";
import { buildHubPayload, createAiTelemetry, type AiTelemetryEvent } from "./ai-telemetry.ts";
import type { AiFeature } from "@/lib/ai-plan";
import type { AiReserveResult } from "./ai-quota.ts";
import { ProviderError } from "./provider.ts";

const USER = "00000000-0000-0000-0000-000000000001";
const envOf =
  (vars: Record<string, string>) =>
  (name: string): string | undefined =>
    vars[name];

function okReservation() {
  const succeed = vi.fn(async () => {});
  const fail = vi.fn(async () => {});
  const result: AiReserveResult = {
    ok: true,
    ticket: {
      requestId: "req-1",
      feature: "plant_identification",
      plan: "beta",
      limit: 300,
      used: 7,
      succeed,
      fail,
    },
  };
  return { result, succeed, fail };
}

function setup(opts: {
  vars?: Record<string, string>;
  reservation?: AiReserveResult;
  clock?: number[];
}) {
  const events: AiTelemetryEvent[] = [];
  const ok = okReservation();
  const reserve = vi.fn(async () => opts.reservation ?? ok.result);
  const sleep = vi.fn(async () => {});
  const clock = [...(opts.clock ?? [])];
  let last = 0;
  const deps: AiGatewayDeps = {
    env: envOf(opts.vars ?? {}),
    telemetry: async (e) => {
      events.push(e);
    },
    reserve: reserve as unknown as AiGatewayDeps["reserve"],
    sleep,
    now: () => (clock.length ? (last = clock.shift()!) : last),
  };
  return { deps, events, reserve, sleep, ...ok };
}

describe("model choice", () => {
  it("uses the default model when nothing is set, and it has a price", () => {
    expect(aiModelChoice("plant_diagnosis", envOf({}))).toMatchObject({
      model: GEMINI_DEFAULT_MODEL,
      source: "default",
    });
  });

  it("prefers the feature's own model, then the shared one", () => {
    const env = envOf({
      GEMINI_MODEL: "gemini-shared",
      GEMINI_MODEL_PLANT_DIAGNOSIS: "gemini-feature",
    });
    expect(aiModelChoice("plant_diagnosis", env)).toMatchObject({
      model: "gemini-feature",
      source: "feature",
    });
    expect(aiModelChoice("plant_identification", env)).toMatchObject({
      model: "gemini-shared",
      source: "shared",
    });
  });

  it("skips a value that is not a model name (a pasted key) and a retired model", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const c = aiModelChoice(
      "plant_identification",
      envOf({
        GEMINI_MODEL_PLANT_IDENTIFICATION: "AIzaSyD-not-a-model",
        GEMINI_MODEL: "gemini-2.5-flash",
      }),
    );
    expect(c).toEqual({
      model: GEMINI_DEFAULT_MODEL,
      source: "default",
      skippedInvalid: true,
      skippedRetired: true,
    });
    expect(JSON.stringify(error.mock.calls)).not.toContain("AIza");
    error.mockRestore();
  });
});

describe("pricing", () => {
  it("lists the default model", () => {
    expect(aiModelPrice(GEMINI_DEFAULT_MODEL)).not.toBeNull();
    expect(aiModelPrice(`models/${GEMINI_DEFAULT_MODEL}`)).toEqual(
      AI_MODEL_PRICES[GEMINI_DEFAULT_MODEL],
    );
  });

  it("bills thinking tokens as output and never guesses an unlisted model", () => {
    const p = AI_MODEL_PRICES[GEMINI_DEFAULT_MODEL];
    const usd = estimateAiCostUsd(GEMINI_DEFAULT_MODEL, {
      inputTokens: 1_000_000,
      outputTokens: 500_000,
      thinkingTokens: 500_000,
    });
    expect(usd).toBeCloseTo(p!.inputUsdPerMTok + p!.outputUsdPerMTok, 6);
    expect(estimateAiCostUsd("some-unknown-model", { inputTokens: 100 })).toBeNull();
    expect(estimateAiCostUsd(GEMINI_DEFAULT_MODEL, {})).toBeNull();
  });
});

describe("retryable provider errors", () => {
  it("marks only errors flagged retryable", () => {
    expect(isRetryableError(new ProviderError("provider_error", "x", "503", true))).toBe(true);
    expect(isRetryableError(new ProviderError("rate_limit", "x"))).toBe(false);
    expect(isRetryableError(new ProviderError("provider_error", "x", "503", true))).toBe(true);
    expect(isRetryableError(new Error("x"))).toBe(false);
  });
});

describe("openAiCall", () => {
  it("refuses without sending and reports ai_quota_denied", async () => {
    const t = setup({
      reservation: {
        ok: false,
        status: 429,
        plan: "beta",
        body: {
          error: "x",
          code: "ai_limit_reached",
          counted: false,
          feature: "plant_identification",
        },
      },
    });
    const opened = await openAiCall(
      null,
      { userId: USER, feature: "plant_identification" },
      t.deps,
    );
    expect(opened).toMatchObject({ ok: false, status: 429 });
    expect(t.events).toEqual([
      {
        eventName: "ai_quota_denied",
        properties: { feature: "plant_identification", why: "used_up", plan: "beta" },
      },
    ]);
  });

  it("passes the global limit secret to the reservation", async () => {
    const t = setup({ vars: { AI_GLOBAL_MONTHLY_CALL_LIMIT: "1234" } });
    await openAiCall(null, { userId: USER, feature: "plant_identification" }, t.deps);
    expect(t.reserve).toHaveBeenCalledWith(null, expect.objectContaining({ globalLimit: 1234 }));
  });

  it("records a successful call with tokens, model and estimated cost", async () => {
    const t = setup({ clock: [1000, 1000, 1800] });
    const opened = await openAiCall(
      null,
      { userId: USER, feature: "plant_identification" },
      t.deps,
    );
    if (!opened.ok) throw new Error("expected ok");
    const { call } = opened;
    expect(call.model).toBe(GEMINI_DEFAULT_MODEL);
    const sent = await call.send(async (model) => `answer from ${model}`);
    expect(sent).toEqual({
      ok: true,
      value: `answer from ${GEMINI_DEFAULT_MODEL}`,
      attempts: 1,
      model: GEMINI_DEFAULT_MODEL,
    });
    await call.succeed({ inputTokens: 1000, outputTokens: 200, model: GEMINI_DEFAULT_MODEL });

    expect(t.succeed).toHaveBeenCalledWith({
      inputTokens: 1000,
      outputTokens: 200,
      model: GEMINI_DEFAULT_MODEL,
      attempts: 1,
    });
    expect(t.events).toHaveLength(1);
    expect(t.events[0]!.eventName).toBe("ai_call");
    expect(t.events[0]!.properties).toMatchObject({
      feature: "plant_identification",
      provider: "gemini",
      model: GEMINI_DEFAULT_MODEL,
      answered_model: GEMINI_DEFAULT_MODEL,
      model_source: "default",
      plan: "beta",
      ok: true,
      reason: null,
      counted: true,
      attempts: 1,
      latency_ms: 800,
      input_tokens: 1000,
      output_tokens: 200,
      estimated_cost_usd: estimateAiCostUsd(GEMINI_DEFAULT_MODEL, {
        inputTokens: 1000,
        outputTokens: 200,
      }),
      price_confirmed: false,
    });
  });

  it("resends once on a retryable error, as one call with two attempts", async () => {
    const t = setup({});
    const opened = await openAiCall(null, { userId: USER, feature: "plant_diagnosis" }, t.deps);
    if (!opened.ok) throw new Error("expected ok");
    const attempt = vi
      .fn()
      .mockRejectedValueOnce(new ProviderError("provider_error", "busy", "gemini_503", true))
      .mockResolvedValueOnce("ok");
    const sent = await opened.call.send(attempt);
    expect(sent).toEqual({ ok: true, value: "ok", attempts: 2, model: GEMINI_DEFAULT_MODEL });
    expect(t.sleep).toHaveBeenCalledWith(AI_RETRY_DELAY_MS);
    await opened.call.succeed({});
    expect(t.succeed).toHaveBeenCalledWith({ attempts: 2 });
    expect(t.events[0]!.properties).toMatchObject({ attempts: 2, ok: true });
  });

  it("does not resend a timeout, a 429 or an unusable answer", async () => {
    for (const err of [
      new ProviderError("timeout", "slow"),
      new ProviderError("rate_limit", "429"),
      new ProviderError("invalid_response", "bad"),
    ]) {
      const t = setup({});
      const opened = await openAiCall(
        null,
        { userId: USER, feature: "plant_identification" },
        t.deps,
      );
      if (!opened.ok) throw new Error("expected ok");
      const attempt = vi.fn().mockRejectedValue(err);
      const sent = await opened.call.send(attempt);
      expect(sent).toEqual({ ok: false, error: err, attempts: 1, model: GEMINI_DEFAULT_MODEL });
      expect(attempt).toHaveBeenCalledTimes(1);
    }
  });

  it("does not resend when the first attempt already took too long", async () => {
    const t = setup({ clock: [0, 0, AI_RETRY_MAX_FIRST_ATTEMPT_MS + 1] });
    const opened = await openAiCall(
      null,
      { userId: USER, feature: "plant_identification" },
      t.deps,
    );
    if (!opened.ok) throw new Error("expected ok");
    const attempt = vi
      .fn()
      .mockRejectedValue(new ProviderError("provider_error", "x", "503", true));
    const sent = await opened.call.send(attempt);
    expect(sent.attempts).toBe(1);
    expect(attempt).toHaveBeenCalledTimes(1);
  });

  it("a failed call never counts and is reported with its reason", async () => {
    const t = setup({});
    const opened = await openAiCall(
      null,
      { userId: USER, feature: "plant_identification" },
      t.deps,
    );
    if (!opened.ok) throw new Error("expected ok");
    const attempt = vi
      .fn()
      .mockRejectedValue(new ProviderError("provider_error", "x", "Gemini HTTP 503", true));
    await opened.call.send(attempt);
    await opened.call.fail("provider_error");
    await opened.call.fail("provider_error"); // reported once
    expect(t.fail).toHaveBeenCalledWith("provider_error", { attempts: 2 });
    expect(t.succeed).not.toHaveBeenCalled();
    expect(t.events).toHaveLength(1);
    expect(t.events[0]!.properties).toMatchObject({
      ok: false,
      counted: false,
      reason: "provider_error",
      attempts: 2,
      estimated_cost_usd: null,
      price_confirmed: null,
    });
  });

  it("prices the model that answered, or the requested one when that is unlisted", async () => {
    const t = setup({});
    const opened = await openAiCall(
      null,
      { userId: USER, feature: "plant_identification" },
      t.deps,
    );
    if (!opened.ok) throw new Error("expected ok");
    await opened.call.succeed({ inputTokens: 100, model: "gemini-3.5-flash-001" });
    expect(t.events[0]!.properties.estimated_cost_usd).toBe(
      estimateAiCostUsd(GEMINI_DEFAULT_MODEL, { inputTokens: 100 }),
    );
  });
});

describe("telemetry", () => {
  const event: AiTelemetryEvent = { eventName: "ai_call", properties: { feature: "x" } };

  it("is off without the Hub secrets", async () => {
    const fetchFn = vi.fn();
    await createAiTelemetry(envOf({}), fetchFn as unknown as typeof fetch, () => null)(event);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("posts one server event without any user identity", async () => {
    const fetchFn = vi.fn(async () => new Response("{}", { status: 200 }));
    const send = createAiTelemetry(
      envOf({ ANALYTICS_HUB_URL: "https://hub.test/events", ANALYTICS_HUB_API_KEY: "k" }),
      fetchFn as unknown as typeof fetch,
      () => null,
    );
    await send(event);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://hub.test/events");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer k");
    const body = JSON.parse(String(init.body));
    expect(body.events[0]).toMatchObject({
      eventName: "ai_call",
      externalUserId: null,
      anonymousId: null,
      sessionId: "server:ai-gateway",
      properties: { feature: "x", source: "server" },
    });
  });

  it("never throws when the Hub is unreachable", async () => {
    const fetchFn = vi.fn(async () => {
      throw new Error("down");
    });
    const send = createAiTelemetry(
      envOf({ ANALYTICS_HUB_URL: "https://hub.test", ANALYTICS_HUB_API_KEY: "k" }),
      fetchFn as unknown as typeof fetch,
      () => null,
    );
    await expect(send(event)).resolves.toBeUndefined();
  });

  it("hands the send to waitUntil when the runtime has one", async () => {
    const fetchFn = vi.fn(async () => new Response("{}"));
    const waited: Promise<unknown>[] = [];
    const send = createAiTelemetry(
      envOf({ ANALYTICS_HUB_URL: "https://hub.test", ANALYTICS_HUB_API_KEY: "k" }),
      fetchFn as unknown as typeof fetch,
      () => (p) => waited.push(p),
    );
    await send(event);
    expect(waited).toHaveLength(1);
    await waited[0];
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("builds the Hub payload", () => {
    const payload = buildHubPayload(event, new Date("2026-12-13T10:00:00Z"));
    expect(payload.events[0]!.occurredAt).toBe("2026-12-13T10:00:00.000Z");
  });
});
