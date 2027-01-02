// Server-side metering for every AI call (Isaly App Foundation, "AI usage and quotas").
//
//  1. reserveAiCall() asks plant_care.reserve_ai_call() to decide atomically (an advisory
//     lock per user and feature, plus one for the app-wide budget) whether one more call fits,
//     and to record it as 'reserved'. Concurrent requests cannot take more places than exist.
//     Nothing is sent to the provider unless this succeeds (fail closed).
//  2. The function calls the provider once with the ticket's request id.
//  3. ticket.succeed() marks the call 'succeeded' (it counts) with the model that answered and the
//     token counts the provider reported; ticket.fail() marks it 'failed' (it never
//     counts against the user's allowance). A reservation never finished expires after
//     AI_RESERVATION_STALE_MINUTES.
//
// The app-wide budget is the cost ceiling, so it counts every request sent to the provider: failed
// and abandoned calls too, and a call that was sent twice counts as two.
//
// The ledger (plant_care.ai_usage) is server-only: written with the service role, read by
// users only as their own totals through get_my_ai_usage(). No prompt, image, answer or provider
// error text is ever stored, only a categorical reason.

import {
  AI_FEATURE_LABELS,
  AI_GLOBAL_MONTHLY_CALL_LIMIT_DEFAULT,
  aiMonthlyLimit,
  aiPeriodReset,
  type AiFeature,
  type AiPlan,
  type AiQuotaErrorBody,
  formatResetDate,
  resolveAiPlan,
} from "@/lib/ai-plan";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- supabase clients are passed untyped
type Db = any;

/** What the provider reported for one call. Token counts come from the provider, never estimates. */
export type AiCallReport = {
  model?: string;
  inputTokens?: number;
  outputTokens?: number;
  thinkingTokens?: number;
  totalTokens?: number;
  attempts?: number;
};

export type AiCallTicket = {
  requestId: string;
  feature: AiFeature;
  plan: AiPlan;
  limit: number;
  /** Calls of this feature this month including this one. */
  used: number;
  succeed: (report: AiCallReport) => Promise<void>;
  /** reason: a short category such as "provider_error", "timeout", "invalid_response". */
  fail: (reason: string, report?: AiCallReport) => Promise<void>;
};

export type AiReserveResult =
  | { ok: true; ticket: AiCallTicket }
  /** plan: the user's plan when it could be read (for telemetry on the refusal). */
  | { ok: false; status: number; body: AiQuotaErrorBody; plan?: AiPlan };

function message(
  code: AiQuotaErrorBody["code"],
  feature: AiFeature,
  extra: Partial<AiQuotaErrorBody>,
): string {
  const name = AI_FEATURE_LABELS[feature];
  switch (code) {
    case "ai_limit_reached": {
      const date = formatResetDate(extra.resetsAt ? new Date(extra.resetsAt) : aiPeriodReset());
      return `Du har använt månadens alla ${extra.limit ?? ""} AI-analyser för ${name.toLowerCase()}. De fylls på ${date}. Inget har räknats för det här försöket.`;
    }
    case "ai_not_in_plan":
      return `${name} ingår inte i din plan. Inget har räknats.`;
    case "ai_unavailable":
      return "AI är inte tillgängligt just nu. Inget har räknats. Försök igen senare.";
    case "ai_failed":
      return "AI-tjänsten kunde inte svara. Inget har räknats. Försök igen senare.";
  }
}

export function quotaError(
  code: AiQuotaErrorBody["code"],
  feature: AiFeature,
  extra: Partial<AiQuotaErrorBody> = {},
): AiQuotaErrorBody {
  return { error: message(code, feature, extra), code, counted: false, feature, ...extra };
}

const clampInt = (n: unknown): number | null =>
  typeof n === "number" && Number.isFinite(n) && n >= 0 ? Math.round(n) : null;

const short = (s: unknown, max: number): string | null =>
  typeof s === "string" && s.trim() ? s.trim().slice(0, max) : null;

function reportColumns(report: AiCallReport = {}) {
  const input = clampInt(report.inputTokens);
  const output = clampInt(report.outputTokens);
  const thinking = clampInt(report.thinkingTokens);
  const total =
    clampInt(report.totalTokens) ??
    (input === null && output === null && thinking === null
      ? null
      : (input ?? 0) + (output ?? 0) + (thinking ?? 0));
  return {
    model: short(report.model, 64),
    input_tokens: input,
    output_tokens: output,
    thinking_tokens: thinking,
    total_tokens: total,
    attempts: clampInt(report.attempts) ?? 1,
  };
}

export function globalLimitFromEnv(value: string | undefined): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : AI_GLOBAL_MONTHLY_CALL_LIMIT_DEFAULT;
}

export async function reserveAiCall(
  admin: Db | null,
  params: {
    userId: string;
    feature: AiFeature;
    plan?: AiPlan;
    globalLimit?: number;
    now?: Date;
    requestId?: string;
  },
): Promise<AiReserveResult> {
  const { feature, userId } = params;
  if (!admin) {
    return { ok: false, status: 503, body: quotaError("ai_unavailable", feature) };
  }
  // The user's plan decides the allowance; an unknown plan sends nothing (fail closed).
  const plan = params.plan ?? resolveAiPlan();
  if (!plan) {
    return { ok: false, status: 503, body: quotaError("ai_unavailable", feature) };
  }
  const limit = aiMonthlyLimit(feature, plan);
  const resetsAt = aiPeriodReset(params.now).toISOString();
  if (limit <= 0) {
    return {
      ok: false,
      status: 403,
      body: quotaError("ai_not_in_plan", feature, { limit: 0 }),
      plan,
    };
  }
  const requestId = params.requestId ?? crypto.randomUUID();
  let data: { result?: string; used?: number; limit?: number } | null = null;
  try {
    const res = await admin.rpc("reserve_ai_call", {
      p_request_id: requestId,
      p_user_id: userId,
      p_feature: feature,
      p_plan: plan,
      p_limit: limit,
      p_global_limit: params.globalLimit ?? AI_GLOBAL_MONTHLY_CALL_LIMIT_DEFAULT,
    });
    if (res.error) throw res.error;
    data = res.data;
  } catch (err) {
    console.error(`[ai-quota] reserve failed for ${feature}`, (err as Error)?.message ?? "");
    return { ok: false, status: 503, body: quotaError("ai_unavailable", feature), plan };
  }

  if (data?.result === "used_up") {
    return {
      ok: false,
      status: 429,
      body: quotaError("ai_limit_reached", feature, {
        limit,
        used: data.used ?? limit,
        resetsAt,
      }),
      plan,
    };
  }
  if (data?.result !== "ok") {
    // "global_budget", "duplicate" or anything unexpected: never send.
    return { ok: false, status: 503, body: quotaError("ai_unavailable", feature), plan };
  }

  let finished = false;
  async function finish(
    status: "succeeded" | "failed",
    reason: string | null,
    report?: AiCallReport,
  ) {
    if (finished) return;
    finished = true;
    try {
      const { error } = await admin
        .from("ai_usage")
        .update({
          status,
          error_reason: reason ? short(reason, 64) : null,
          finished_at: new Date().toISOString(),
          ...reportColumns(report),
        })
        .eq("request_id", requestId)
        .eq("status", "reserved");
      if (error) throw error;
    } catch (err) {
      // The reservation then expires on its own; a lost 'succeeded' undercounts, never overcounts.
      console.error(`[ai-quota] finish failed for ${feature}`, (err as Error)?.message ?? "");
    }
  }

  return {
    ok: true,
    ticket: {
      requestId,
      feature,
      plan,
      limit,
      used: data.used ?? 0,
      succeed: (report) => finish("succeeded", null, report),
      fail: (reason, report) => finish("failed", reason, report),
    },
  };
}
