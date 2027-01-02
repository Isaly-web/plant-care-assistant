// Sends a shared funnel milestone (see funnel.ts). Best effort: never throws, never blocks.
import { claimMilestone, type FunnelMilestone } from "@/lib/funnel";
import { trackEvent } from "@/lib/track-event";
// A static import on purpose: loading it dynamically, while other modules import it statically, put
// the bundler's helper in an import cycle and crashed the built server (scripts/smoke-server.mjs).
import { countPlants } from "@/services/plantService";

function storage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function trackMilestone(milestone: FunnelMilestone, userId: string, reached: boolean) {
  if (claimMilestone({ milestone, userId, reached, storage: storage() })) trackEvent(milestone);
}

/** After a plant is added: first_core_action when it is the user's only plant (example data counts
 * as plants too, so someone who starts with it is not counted). */
export function trackFirstPlantIfFirst(userId: string | undefined) {
  if (!userId || typeof window === "undefined") return;
  countPlants()
    .then((n) => trackMilestone("first_core_action", userId, n === 1))
    .catch(() => {});
}
