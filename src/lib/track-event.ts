// Best-effort analytics call for app code. The SDK is loaded lazily and any
// failure is swallowed — analytics must never block or break the app (same
// pattern as Coop Chronicle). Event names follow Isaly Platform's
// docs/analytics-contract.md (repo isaly-platform; noun_past_tense); no emails, names or free text
// in properties.
export function trackEvent(eventName: string, properties?: Record<string, unknown>): void {
  if (typeof window === "undefined") return;
  import("@/lib/analytics-sdk")
    .then(({ analytics }) => analytics.track(eventName, properties))
    .catch(() => {});
}
