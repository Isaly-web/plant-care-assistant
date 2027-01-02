// The shared Isaly funnel (Isaly App Foundation, "Analytics"): landing_view, signup_started,
// signup_completed, onboarding_completed, first_core_action, in that order.
// - first_core_action: the user adds their first plant.
// - onboarding_completed is not sent: this app has no onboarding or setup step to complete.
// Each milestone is sent at most once per user per device (a localStorage marker), best effort.

import type { KeyValueStore } from "@/lib/auth-analytics";

export type FunnelMilestone = "first_core_action";

const MARKER_PREFIX = "__funnel:";

function safeGet(store: KeyValueStore | null, key: string): string | null {
  try {
    return store ? store.getItem(key) : null;
  } catch {
    return null;
  }
}

function safeSet(store: KeyValueStore | null, key: string, value: string): void {
  try {
    store?.setItem(key, value);
  } catch {
    /* storage unavailable: the event may be sent again on another visit, never blocked */
  }
}

/**
 * True when the milestone should be sent now. `reached` is whether this action reached it (for
 * example, the added plant is the user's only one). Marks it as sent as a side effect.
 */
export function claimMilestone(params: {
  milestone: FunnelMilestone;
  userId: string;
  reached: boolean;
  storage: KeyValueStore | null;
}): boolean {
  const { milestone, userId, reached, storage } = params;
  if (!reached || !userId) return false;
  const key = `${MARKER_PREFIX}${milestone}:${userId}`;
  if (safeGet(storage, key) === "1") return false;
  safeSet(storage, key, "1");
  return true;
}
