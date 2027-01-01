import { supabase } from "@/integrations/supabase/client";
import type { AiUsageRow } from "@/lib/ai-usage";

/** The signed-in user's own AI usage totals since `since` (get_my_ai_usage in the database). */
export async function fetchMyAiUsage(since: Date): Promise<AiUsageRow[]> {
  const { data, error } = await supabase.rpc(
    "get_my_ai_usage" as never,
    { p_since: since.toISOString() } as never,
  );
  if (error) throw error;
  return (data ?? []) as AiUsageRow[];
}
