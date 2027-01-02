import { useQuery } from "@tanstack/react-query";
import { useAuth } from "./useAuth";
import { aiPeriodStart, resolveAiPlan } from "@/lib/ai-plan";
import { summarizeAiUsage } from "@/lib/ai-usage";
import { fetchMyAiUsage } from "@/services/aiUsageService";

/** Prefix of the usage query: invalidate it after an AI call so the numbers follow. */
export const AI_USAGE_KEY = ["ai-usage"] as const;

/** The signed-in user's AI usage this month. The server enforces the limits; this only shows them. */
export function useMyAiUsage() {
  const { user } = useAuth();
  const now = new Date();
  const query = useQuery({
    queryKey: [...AI_USAGE_KEY, user?.id, aiPeriodStart(now).toISOString()],
    queryFn: () => fetchMyAiUsage(aiPeriodStart(now)),
    enabled: Boolean(user),
  });
  const plan = resolveAiPlan();
  return { query, summary: query.data && plan ? summarizeAiUsage(query.data, plan, now) : null };
}
