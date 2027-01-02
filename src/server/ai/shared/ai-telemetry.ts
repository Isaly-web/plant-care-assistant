// Server-side AI telemetry to Isaly Platform's Analytics Hub (the same endpoint and project key as
// the browser proxy in src/routes/api/public/track.ts, set as server environment variables
// ANALYTICS_HUB_URL and ANALYTICS_HUB_API_KEY). One `ai_call` event per AI call from the gateway
// (ai-gateway.ts) and one `ai_quota_denied` event per call refused before anything was sent, so
// the Hub can show which model each feature uses, what the calls cost and why calls fail.
//
// Only categorical metadata and counts are sent: feature, provider, model, plan, outcome, attempts,
// latency, token counts and the estimated cost. Never a key, a prompt, an image, an answer, a user
// id or provider error text. Off when the secrets are not set; never breaks or delays a feature.

import type { EnvGet } from "./ai-models.ts";

export const AI_CALL_EVENT = "ai_call";
export const AI_QUOTA_DENIED_EVENT = "ai_quota_denied";
// Analytics Hub needs a session id; server events share one so they never mix with visitors'.
export const AI_TELEMETRY_SESSION_ID = "server:ai-gateway";
export const AI_TELEMETRY_TIMEOUT_MS = 10_000;

export type AiTelemetryProperties = Record<string, string | number | boolean | null>;

export type AiTelemetryEvent = {
  eventName: typeof AI_CALL_EVENT | typeof AI_QUOTA_DENIED_EVENT;
  properties: AiTelemetryProperties;
};

export type AiTelemetrySend = (event: AiTelemetryEvent) => Promise<void>;

type WaitUntil = (promise: Promise<unknown>) => void;

/** Vercel's waitUntil for the current request: the send then runs after the response has gone
 * out. Null outside a Vercel function (tests, local dev), where the caller awaits the send. */
export function vercelWaitUntil(): WaitUntil | null {
  try {
    const ctx = (
      globalThis as Record<
        symbol,
        { get?: () => { waitUntil?: WaitUntil } | undefined } | undefined
      >
    )[Symbol.for("@vercel/request-context")];
    const waitUntil = ctx?.get?.()?.waitUntil;
    return typeof waitUntil === "function" ? waitUntil : null;
  } catch {
    return null;
  }
}

export function buildHubPayload(event: AiTelemetryEvent, now: Date = new Date()) {
  return {
    events: [
      {
        eventName: event.eventName,
        externalUserId: null,
        anonymousId: null,
        sessionId: AI_TELEMETRY_SESSION_ID,
        occurredAt: now.toISOString(),
        properties: { ...event.properties, source: "server" },
      },
    ],
  };
}

export function createAiTelemetry(
  env: EnvGet,
  fetchFn: typeof fetch = fetch,
  getWaitUntil: () => WaitUntil | null = vercelWaitUntil,
): AiTelemetrySend {
  const post = async (url: string, key: string, event: AiTelemetryEvent) => {
    try {
      const res = await fetchFn(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
          "User-Agent": "PlantCare-AiTelemetry/1.0",
        },
        body: JSON.stringify(buildHubPayload(event)),
        signal: AbortSignal.timeout(AI_TELEMETRY_TIMEOUT_MS),
      });
      if (!res.ok) console.warn(`[ai-telemetry] hub responded ${res.status}`);
    } catch (err) {
      const timedOut = err instanceof Error && err.name === "TimeoutError";
      console.warn(`[ai-telemetry] hub ${timedOut ? "timed out" : "unreachable"}`);
    }
  };
  return async (event) => {
    const url = env("ANALYTICS_HUB_URL");
    const key = env("ANALYTICS_HUB_API_KEY");
    if (!url || !key) return;
    const waitUntil = getWaitUntil();
    if (waitUntil) {
      waitUntil(post(url, key, event));
      return;
    }
    await post(url, key, event);
  };
}
