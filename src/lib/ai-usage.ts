// The signed-in user's AI usage for the current month (Isaly App Foundation, "AI usage and
// quotas"): built from get_my_ai_usage() rows and the plan's limits, which come from the same file
// the AI server routes enforce (src/lib/ai-plan.ts). Pure, no I/O.
import {
  AI_FEATURES,
  aiMonthlyLimit,
  aiPeriodReset,
  type AiFeature,
  type AiPlan,
} from "./ai-plan.ts";

export type AiUsageRow = {
  feature: string;
  model: string | null;
  status: string;
  calls: number;
  input_tokens: number;
  output_tokens: number;
  thinking_tokens: number;
  total_tokens: number;
};

export type FeatureUsage = {
  feature: AiFeature;
  limit: number;
  /** Successful calls plus calls in flight: what the allowance counts. */
  used: number;
  remaining: number;
  state: "ok" | "low" | "limit_reached" | "not_in_plan";
  /** Tokens of the successful calls. */
  totalTokens: number;
};

export type ModelTokens = {
  model: string;
  calls: number;
  inputTokens: number;
  outputTokens: number;
  thinkingTokens: number;
  totalTokens: number;
};

export type AiUsageSummary = {
  plan: AiPlan;
  features: FeatureUsage[];
  models: ModelTokens[];
  totals: {
    inputTokens: number;
    outputTokens: number;
    thinkingTokens: number;
    totalTokens: number;
  };
  resetsAt: Date;
};

/** "Only a few left": at most this share of the allowance remains. */
const LOW_SHARE = 0.1;

const num = (v: unknown) => (typeof v === "number" ? v : Number(v) || 0);

export function featureState(used: number, limit: number): FeatureUsage["state"] {
  if (limit <= 0) return "not_in_plan";
  if (used >= limit) return "limit_reached";
  if (limit - used <= Math.max(1, Math.floor(limit * LOW_SHARE))) return "low";
  return "ok";
}

export function summarizeAiUsage(
  rows: AiUsageRow[],
  plan: AiPlan,
  now: Date = new Date(),
): AiUsageSummary {
  const features = AI_FEATURES.map((feature) => {
    const limit = aiMonthlyLimit(feature, plan);
    const used = rows
      .filter((r) => r.feature === feature && (r.status === "succeeded" || r.status === "reserved"))
      .reduce((n, r) => n + num(r.calls), 0);
    return {
      feature,
      limit,
      used,
      remaining: Math.max(0, limit - used),
      state: featureState(used, limit),
      totalTokens: rows
        .filter((r) => r.feature === feature && r.status === "succeeded")
        .reduce((n, r) => n + num(r.total_tokens), 0),
    };
  });

  // Tokens are what the provider reported for successful calls.
  const byModel = new Map<string, ModelTokens>();
  for (const r of rows) {
    if (r.status !== "succeeded") continue;
    const model = r.model ?? "–";
    const m = byModel.get(model) ?? {
      model,
      calls: 0,
      inputTokens: 0,
      outputTokens: 0,
      thinkingTokens: 0,
      totalTokens: 0,
    };
    m.calls += num(r.calls);
    m.inputTokens += num(r.input_tokens);
    m.outputTokens += num(r.output_tokens);
    m.thinkingTokens += num(r.thinking_tokens);
    m.totalTokens += num(r.total_tokens);
    byModel.set(model, m);
  }
  const models = [...byModel.values()].sort((a, b) => b.totalTokens - a.totalTokens);
  const totals = models.reduce(
    (t, m) => ({
      inputTokens: t.inputTokens + m.inputTokens,
      outputTokens: t.outputTokens + m.outputTokens,
      thinkingTokens: t.thinkingTokens + m.thinkingTokens,
      totalTokens: t.totalTokens + m.totalTokens,
    }),
    { inputTokens: 0, outputTokens: 0, thinkingTokens: 0, totalTokens: 0 },
  );
  return { plan, features, models, totals, resetsAt: aiPeriodReset(now) };
}
