// The shared AI gateway (Isaly App Foundation, "AI usage and quotas": "every AI request goes
// through the app's shared AI gateway"). Every AI feature opens its call here; nothing else
// decides the model, reserves the allowance or reports to Analytics Hub.
//
// For one call it:
//  1. picks the provider and model for the feature from the server environment variables (ai-models.ts),
//  2. reserves the call in the user's monthly allowance and the app-wide budget, atomically in
//     Postgres (ai-quota.ts), and sends nothing if that is refused or cannot be checked (fail
//     closed). A refusal is reported to Analytics Hub as ai_quota_denied,
//  3. sends the request through the feature's own provider code. If the provider answers that it
//     is briefly unavailable (an error marked `retryable`: HTTP 500/502/503/504), it
//     waits a moment and sends it once more. The resend belongs to the same call: one request id,
//     one place in the allowance, `attempts` = 2 (two requests in the app-wide budget). Nothing else is resent: not a timeout, not a 429,
//     not an unusable answer,
//  4. records the outcome on the ledger row (only succeeded counts against the user's
//     allowance; the app-wide budget counts every request sent) with the model
//     that answered and the provider's token counts, and sends one ai_call event to Analytics Hub
//     with the estimated cost from the shared price table (@isaly/app-foundation/ai).

import type { AiFeature, AiPlan, AiQuotaErrorBody } from "@/lib/ai-plan";
import { AI_PROVIDER, aiModelChoice, type AiModelChoice, type EnvGet } from "./ai-models.ts";
import { aiModelPrice, estimateAiCostUsd } from "@isaly/app-foundation/ai";
import { serverEnv } from "./env.ts";
import {
  globalLimitFromEnv,
  reserveAiCall,
  type AiCallReport,
  type AiCallTicket,
} from "./ai-quota.ts";
import {
  AI_CALL_EVENT,
  AI_QUOTA_DENIED_EVENT,
  createAiTelemetry,
  type AiTelemetrySend,
} from "./ai-telemetry.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- supabase clients are passed untyped
type Db = any;

/** Wait before the single resend. */
export const AI_RETRY_DELAY_MS = 1_500;
/** No resend when the first attempt already took this long: the server route's own time limit
 * must leave room for a second request of the same length. */
export const AI_RETRY_MAX_FIRST_ATTEMPT_MS = 20_000;

/** A provider error the gateway may resend once. Providers set `retryable` on their errors. */
export function isRetryableError(err: unknown): boolean {
  return (
    typeof err === "object" && err !== null && (err as { retryable?: unknown }).retryable === true
  );
}

export type AiSendResult<T> =
  | { ok: true; value: T; attempts: number; model: string }
  | { ok: false; error: unknown; attempts: number; model: string };

export type AiCall = {
  requestId: string;
  feature: AiFeature;
  plan: AiPlan;
  limit: number;
  /** Calls of this feature this month including this one. */
  used: number;
  provider: string;
  model: string;
  choice: AiModelChoice;
  /** Sends the request (`attempt` gets the model), resending once on a retryable error. */
  send: <T>(attempt: (model: string) => Promise<T>) => Promise<AiSendResult<T>>;
  /** The call succeeded and counts. `attempts` is filled in from send(). */
  succeed: (report?: AiCallReport) => Promise<void>;
  /** The call failed and never counts against the user's allowance. reason: a short category, never provider text. */
  fail: (reason: string, report?: AiCallReport) => Promise<void>;
};

export type AiOpenResult =
  { ok: true; call: AiCall } | { ok: false; status: number; body: AiQuotaErrorBody };

export type AiGatewayDeps = {
  env?: EnvGet;
  telemetry?: AiTelemetrySend;
  reserve?: typeof reserveAiCall;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
};

const DENIED_WHY: Record<AiQuotaErrorBody["code"], string> = {
  ai_limit_reached: "used_up",
  ai_not_in_plan: "not_in_plan",
  ai_unavailable: "unavailable",
  ai_failed: "failed",
};

const count = (n: unknown): number | null =>
  typeof n === "number" && Number.isFinite(n) && n >= 0 ? Math.round(n) : null;

export async function openAiCall(
  admin: Db | null,
  params: { userId: string; feature: AiFeature; plan?: AiPlan },
  deps: AiGatewayDeps = {},
): Promise<AiOpenResult> {
  const env = deps.env ?? serverEnv;
  const telemetry = deps.telemetry ?? createAiTelemetry(env);
  const reserve = deps.reserve ?? reserveAiCall;
  const now = deps.now ?? Date.now;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const { feature } = params;

  const choice = aiModelChoice(feature, env);
  const { model } = choice;

  const reservation = await reserve(admin, {
    userId: params.userId,
    feature,
    plan: params.plan,
    globalLimit: globalLimitFromEnv(env("AI_GLOBAL_MONTHLY_CALL_LIMIT")),
  });
  if (!reservation.ok) {
    await telemetry({
      eventName: AI_QUOTA_DENIED_EVENT,
      properties: {
        feature,
        why: DENIED_WHY[reservation.body.code] ?? reservation.body.code,
        plan: reservation.plan ?? null,
      },
    });
    return { ok: false, status: reservation.status, body: reservation.body };
  }
  const ticket: AiCallTicket = reservation.ticket;

  let attempts = 0;
  let started: number | null = null;

  async function send<T>(attempt: (model: string) => Promise<T>): Promise<AiSendResult<T>> {
    started ??= now();
    const first = now();
    attempts++;
    try {
      return { ok: true, value: await attempt(model), attempts, model };
    } catch (err) {
      const failed = { ok: false as const, error: err, attempts, model };
      if (!isRetryableError(err) || attempts > 1) return failed;
      if (now() - first > AI_RETRY_MAX_FIRST_ATTEMPT_MS) return failed;
      console.warn(`[ai-gateway] ${feature}: provider unavailable; sending once more`);
      await sleep(AI_RETRY_DELAY_MS);
      attempts++;
      try {
        return { ok: true, value: await attempt(model), attempts, model };
      } catch (err2) {
        return { ok: false, error: err2, attempts, model };
      }
    }
  }

  let reported = false;
  async function finish(ok: boolean, reason: string | null, report: AiCallReport = {}) {
    const full: AiCallReport = { ...report, attempts: report.attempts ?? Math.max(attempts, 1) };
    if (ok) await ticket.succeed(full);
    else await ticket.fail(reason ?? "failed", full);
    if (reported) return;
    reported = true;

    const answered = typeof full.model === "string" && full.model.trim() ? full.model.trim() : null;
    // Price the model that answered when it is listed, else the one requested.
    const priced = aiModelPrice(answered) ? answered : model;
    const costUsd = estimateAiCostUsd(priced, full);
    await telemetry({
      eventName: AI_CALL_EVENT,
      properties: {
        feature,
        provider: AI_PROVIDER,
        model,
        answered_model: answered,
        model_source: choice.source,
        model_config_invalid: choice.skippedInvalid,
        model_config_retired: choice.skippedRetired,
        plan: ticket.plan,
        ok,
        reason: ok ? null : (reason ?? "failed"),
        counted: ok,
        attempts: full.attempts ?? 1,
        latency_ms: started === null ? null : now() - started,
        input_tokens: count(full.inputTokens),
        output_tokens: count(full.outputTokens),
        thinking_tokens: count(full.thinkingTokens),
        total_tokens: count(full.totalTokens),
        estimated_cost_usd: costUsd,
        price_confirmed: costUsd === null ? null : (aiModelPrice(priced)?.confirmed ?? false),
      },
    });
  }

  return {
    ok: true,
    call: {
      requestId: ticket.requestId,
      feature,
      plan: ticket.plan,
      limit: ticket.limit,
      used: ticket.used,
      provider: AI_PROVIDER,
      model,
      choice,
      send,
      succeed: (report) => finish(true, null, report),
      fail: (reason, report) => finish(false, reason, report),
    },
  };
}
