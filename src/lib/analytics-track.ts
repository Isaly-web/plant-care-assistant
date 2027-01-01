// Pure helpers for the /api/public/track proxy (routes/api/public/track.ts),
// split out so they can be unit-tested without a server. No I/O here.
import { sanitizeProperties } from "./analytics-sanitize";

export type IncomingEvent = {
  event_id?: string;
  external_user_id?: string | null;
  anonymous_id?: string | null;
  event_name?: string;
  properties?: Record<string, unknown>;
  session_id?: string;
  timestamp?: string;
};

export type HubEvent = {
  eventName: string;
  externalUserId: string | null;
  anonymousId: string | null;
  sessionId: string;
  occurredAt?: string;
  properties: Record<string, unknown>;
};

// Analytics Hub's V1AnalyticsEventSchema (Isaly Platform, repo isaly-platform:
// services/analytics/v1-analytics.server.ts) rejects the WHOLE batch with a
// 400 if any single event breaks one of these limits. Dropping such an event
// here, individually, keeps one bad event from taking its neighbours down.
const MAX_ID_LENGTH = 200;
const MAX_TIMESTAMP_LENGTH = 50;
const MAX_EVENT_ID_LENGTH = 64;

function isIdOrNull(v: unknown): v is string | null | undefined {
  return v == null || (typeof v === "string" && v.length <= MAX_ID_LENGTH);
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function isValidIncomingEvent(
  e: unknown,
): e is IncomingEvent & { event_name: string; session_id: string } {
  if (!isPlainObject(e)) return false;
  const ev = e as IncomingEvent;
  return (
    typeof ev.event_name === "string" &&
    ev.event_name.trim().length > 0 &&
    ev.event_name.length <= MAX_ID_LENGTH &&
    typeof ev.session_id === "string" &&
    ev.session_id.trim().length > 0 &&
    ev.session_id.length <= MAX_ID_LENGTH &&
    isIdOrNull(ev.external_user_id) &&
    isIdOrNull(ev.anonymous_id) &&
    (ev.timestamp == null ||
      (typeof ev.timestamp === "string" && ev.timestamp.length <= MAX_TIMESTAMP_LENGTH)) &&
    (ev.properties == null || isPlainObject(ev.properties))
  );
}

export function prepareHubEvents(
  events: unknown[],
  geo: { country?: string | null; region?: string | null },
): { events: HubEvent[]; dropped: number } {
  const out: HubEvent[] = [];
  for (const e of events) {
    if (!isValidIncomingEvent(e)) continue;
    // Masked here as well as in the browser SDK: an old cached client or a
    // hand-built request must not be able to store a URL secret.
    const properties = { ...(sanitizeProperties(e.properties) ?? {}) };
    // Geo is only attached to the SDK's one-time `$context` event, not every
    // event — see analytics-sdk.ts.
    if (e.event_name === "$context") {
      if (geo.country) properties.country = geo.country;
      if (geo.region) properties.region = geo.region;
    }
    // The client's idempotency key rides along in properties (Analytics
    // Service has no column for it) so duplicates from ambiguous retries can
    // be recognised later.
    if (
      typeof e.event_id === "string" &&
      e.event_id.length > 0 &&
      e.event_id.length <= MAX_EVENT_ID_LENGTH &&
      properties.$event_id === undefined
    ) {
      properties.$event_id = e.event_id;
    }
    out.push({
      eventName: e.event_name,
      externalUserId: e.external_user_id ?? null,
      anonymousId: e.anonymous_id ?? null,
      sessionId: e.session_id,
      occurredAt: e.timestamp,
      properties,
    });
  }
  return { events: out, dropped: events.length - out.length };
}

// Maps Analytics Hub's response to what the proxy tells the browser, so the
// SDK can tell "retry later" from "this payload is bad":
//  - Hub 400/413/422: our payload was rejected -> 400 (permanent for the SDK)
//  - Hub 429: rate limited -> 429, with Retry-After passed through
//  - anything else (5xx, 401/403 from a mis-set key, ...): 502 (retryable,
//    but bounded by the SDK's attempt budget)
export function mapHubStatus(
  hubStatus: number,
  hubRetryAfter: string | null,
): { status: number; retryAfter?: string } {
  if (hubStatus === 400 || hubStatus === 413 || hubStatus === 422) return { status: 400 };
  if (hubStatus === 429) {
    return hubRetryAfter ? { status: 429, retryAfter: hubRetryAfter } : { status: 429 };
  }
  return { status: 502 };
}
