// AI allowances (Isaly App Foundation, "AI usage and quotas" and "AI limits"). The single
// definition: the AI server routes enforce these numbers, and the usage page and the help read them.
// Plain TypeScript with no server or browser imports, so both sides import this same file.
//
// Calls and tokens are two measures. Allowances count calls (successful ones only); tokens are
// recorded for insight and cost. Allowances run per calendar month in UTC.

export const AI_FEATURES = ["plant_identification", "plant_diagnosis"] as const;
export type AiFeature = (typeof AI_FEATURES)[number];

export const AI_FEATURE_LABELS: Record<AiFeature, string> = {
  plant_identification: "Växtidentifiering",
  plant_diagnosis: "Växtdiagnos",
};

/** The app sells no plan yet, so everyone is on "beta". Free, trial and paid levels are added here
 * and in resolveAiPlan() when Isaly decides to sell one. */
export type AiPlan = "beta";

export const AI_PLAN_LABELS: Record<AiPlan, string> = { beta: "Beta" };

/** The one plan function: which allowance a user has. Null means unknown, and then nothing is sent. */
export function resolveAiPlan(): AiPlan | null {
  return "beta";
}

/** Every feature's allowance per user and month during the beta. PROVISIONAL: a default picked when
 * the limits were built, not yet confirmed by Isaly. This is the only place to change it. */
const BETA_MONTHLY_LIMIT = 100;

/** Successful AI calls per user, feature and calendar month. 0 means "not in the plan". */
export const AI_MONTHLY_LIMITS: Record<AiPlan, Record<AiFeature, number>> = {
  beta: { plant_identification: BETA_MONTHLY_LIMIT, plant_diagnosis: BETA_MONTHLY_LIMIT },
};

/**
 * App-wide budget: requests sent to the AI provider for all users together in one calendar month.
 * Failed calls and resends count here, because they can cost money, though they never count against
 * a user's allowance. Changed per environment with AI_GLOBAL_MONTHLY_CALL_LIMIT. PROVISIONAL.
 */
export const AI_GLOBAL_MONTHLY_CALL_LIMIT_DEFAULT = 2000;

export function aiMonthlyLimit(feature: AiFeature, plan: AiPlan): number {
  return AI_MONTHLY_LIMITS[plan][feature];
}

/** 00:00 UTC on the 1st of this month. */
export function aiPeriodStart(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/** When the allowance starts again: 00:00 UTC on the 1st of next month. */
export function aiPeriodReset(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
}

const RESET_DATE = new Intl.DateTimeFormat("sv-SE", {
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

/** The reset date as the app writes it, e.g. "1 februari". */
export const formatResetDate = (date: Date): string => RESET_DATE.format(date);

/**
 * Codes an AI server route answers with when there is no AI answer. `counted` is always false: a
 * refused or failed call costs the user nothing.
 * - ai_limit_reached: the user's allowance for this feature is used up this month.
 * - ai_not_in_plan:   the feature is not in the user's plan (limit 0).
 * - ai_unavailable:   the app-wide budget is used up, or usage could not be read (fail closed).
 * - ai_failed:        the provider failed or answered unusably.
 */
export type AiQuotaCode = "ai_limit_reached" | "ai_not_in_plan" | "ai_unavailable" | "ai_failed";

export type AiQuotaErrorBody = {
  /** The Swedish text the app shows next to the AI action. */
  error: string;
  code: AiQuotaCode;
  counted: false;
  feature: AiFeature;
  limit?: number;
  used?: number;
  resetsAt?: string;
};
