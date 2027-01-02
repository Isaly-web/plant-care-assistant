import { maskSensitiveUrl, sanitizeProperties } from "./analytics-sanitize";

type AnalyticsConfig = { endpoint?: string };
type QueuedEvent = {
  // Client-generated idempotency key. The server proxy forwards it as
  // properties.$event_id so a duplicate caused by an ambiguous retry can be
  // recognised downstream (Analytics Hub does not dedupe on it yet).
  event_id: string;
  external_user_id: string | null;
  anonymous_id: string;
  event_name: string;
  properties?: Record<string, unknown>;
  session_id: string;
  timestamp: string;
};
// A queued event plus its delivery bookkeeping. `attempts` counts failed
// *retryable* sends; `solo` marks an event that must be sent on its own
// because the batch it was in was rejected as invalid (see settle()).
type QueueEntry = { event: QueuedEvent; attempts: number; solo: boolean };

const DEFAULTS = {
  endpoint: "/api/public/track",
  flushIntervalMs: 5000,
  batchSize: 10,
  sessionTimeoutMs: 30 * 60 * 1000,
};

// Delivery limits. See docs/analytics-delivery.md for the guarantees these
// add up to (at-least-once, bounded, best effort — not exactly-once).
const MAX_BATCH_EVENTS = 50; // keeps a keepalive request well under the 64 KB cap
const MAX_QUEUE_EVENTS = 500; // in-memory; oldest dropped first beyond this
const MAX_PRE_INIT_EVENTS = 100; // track() calls made before init()
const MAX_ATTEMPTS = 8; // retryable failures per event before it is dropped
const BASE_BACKOFF_MS = 2_000;
const MAX_BACKOFF_MS = 5 * 60_000;
const MAX_EVENT_AGE_MS = 24 * 60 * 60_000; // older events are not worth sending
const MAX_PERSISTED_EVENTS = 100;
// After pagehide, activity within this window is still part of the teardown.
const ALIVE_GRACE_MS = 250;
const MAX_PERSISTED_BYTES = 50_000;

const SESSION_STORAGE_KEY = "__ah_session";
// Unacknowledged events, kept so a reload/crash/closed tab does not lose
// them. Taken over (and cleared) by the next init(), in any tab.
const QUEUE_STORAGE_KEY = "__ah_queue";
// Persistent (localStorage, not sessionStorage) — survives across browser
// sessions, unlike session_id. See docs/analytics-contract.md ("Anonymous
// identity") in Isaly Platform (repo isaly-platform).
const ANONYMOUS_ID_STORAGE_KEY = "__ah_anon";
// First-touch acquisition (referrer/landing page/UTM), captured once and
// never overwritten by later navigation — see "Acquisition" below.
const ACQUISITION_STORAGE_KEY = "__ah_acquisition";
// Which anonymous_id the one-time `$context` event has already been sent
// for, so a page reload doesn't resend the same device/language/acquisition
// snapshot on every init(). Compared against the current anonymous_id (not
// just "sent: true") so a rotated id — e.g. after reset() — gets a fresh
// `$context` event, since it represents a new anonymous identity.
const CONTEXT_SENT_STORAGE_KEY = "__ah_context_sent_for";

function genId(): string {
  return crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2);
}

type AcquisitionInfo = {
  referrer: string | null;
  landingPage: string | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmContent: string | null;
  utmTerm: string | null;
};

function maskUrlOrNull(value: string | null | undefined): string | null {
  return value ? maskSensitiveUrl(value) : null;
}

function readAcquisitionFromCurrentPage(): AcquisitionInfo {
  const params = new URLSearchParams(window.location.search);
  return {
    // maskSensitiveUrl: a referrer or path can itself be a secret-bearing
    // URL (/invite/<token>, /reset-password?...) — the page type is kept,
    // the secret part is not. See analytics-sanitize.ts.
    referrer: maskUrlOrNull(document.referrer),
    // Path only, not the full URL — avoids capturing unrelated query
    // params that might land in the same URL as UTM params. UTM params
    // themselves are extracted individually below. The path is masked
    // because /invite/<token> carries the invite token in the path itself.
    landingPage: maskUrlOrNull(window.location.pathname),
    utmSource: params.get("utm_source"),
    utmMedium: params.get("utm_medium"),
    utmCampaign: params.get("utm_campaign"),
    utmContent: params.get("utm_content"),
    utmTerm: params.get("utm_term"),
  };
}

// Exported for tests. Reads the persisted first-touch acquisition record if
// one exists; otherwise captures the current page as the first touch and
// persists it.
export function loadOrCreateAcquisition(): AcquisitionInfo {
  try {
    const raw = window.localStorage.getItem(ACQUISITION_STORAGE_KEY);
    if (raw) {
      const stored = JSON.parse(raw) as AcquisitionInfo;
      // Records written before masking existed can hold a raw invite path;
      // re-mask on read (and persist the cleaned value) so the old token is
      // never sent again by a returning visitor.
      const landingPage = maskUrlOrNull(stored.landingPage);
      const referrer = maskUrlOrNull(stored.referrer);
      if (landingPage !== stored.landingPage || referrer !== stored.referrer) {
        const cleaned = { ...stored, landingPage, referrer };
        try {
          window.localStorage.setItem(ACQUISITION_STORAGE_KEY, JSON.stringify(cleaned));
        } catch {
          /* ignore */
        }
        return cleaned;
      }
      return stored;
    }
  } catch {
    /* ignore, e.g. storage disabled or corrupt value */
  }
  const info = readAcquisitionFromCurrentPage();
  try {
    window.localStorage.setItem(ACQUISITION_STORAGE_KEY, JSON.stringify(info));
  } catch {
    /* ignore, e.g. storage disabled — info still works for this page load */
  }
  return info;
}

// Deliberately small and dependency-free (no ua-parser-js etc. in
// package.json) — same scope as the existing hand-rolled `useIsMobile`
// hook (src/hooks/use-mobile.tsx). Good enough for coarse analytics
// segmentation, not meant to be exhaustive UA-sniffing.
export function detectDeviceType(userAgent: string): "mobile" | "tablet" | "desktop" {
  const ua = userAgent.toLowerCase();
  const isAndroidTablet = /android/.test(ua) && !/mobile/.test(ua);
  if (/ipad|tablet|nexus 7|nexus 10|sm-t\d/.test(ua) || isAndroidTablet) {
    return "tablet";
  }
  if (/mobi|iphone|ipod|android/.test(ua)) {
    return "mobile";
  }
  return "desktop";
}

export function detectBrowser(userAgent: string): string {
  if (/edg\//i.test(userAgent)) return "Edge";
  if (/opr\/|opera/i.test(userAgent)) return "Opera";
  if (/chrome\/|crios\//i.test(userAgent) && !/edg\//i.test(userAgent)) return "Chrome";
  if (/firefox\//i.test(userAgent)) return "Firefox";
  if (/safari\//i.test(userAgent) && !/chrome\/|crios\//i.test(userAgent)) return "Safari";
  return "Other";
}

export function detectOS(userAgent: string): string {
  if (/windows/i.test(userAgent)) return "Windows";
  if (/iphone|ipad|ipod/i.test(userAgent)) return "iOS";
  if (/mac os x/i.test(userAgent)) return "macOS";
  if (/android/i.test(userAgent)) return "Android";
  if (/linux/i.test(userAgent)) return "Linux";
  return "Other";
}

type SendOutcome = "ok" | "retry" | "permanent";

// 2xx: stored. 408/425/429/5xx: transient — retry with backoff. Any other
// 4xx (e.g. 400 from a validation failure): the request itself is bad and
// resending it unchanged can never succeed.
export function classifyHttpStatus(status: number): SendOutcome {
  if (status >= 200 && status < 300) return "ok";
  if (status === 408 || status === 425 || status === 429 || status >= 500) return "retry";
  return "permanent";
}

// Exponential backoff (2s, 4s, 8s ... capped at 5 min) with up to 25%
// jitter so tabs/devices recovering from the same outage don't synchronise.
// A server-sent Retry-After raises the floor but never exceeds the cap.
export function backoffDelayMs(
  failures: number,
  retryAfterMs: number | null = null,
  random: () => number = Math.random,
): number {
  const exp = Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * 2 ** Math.max(0, failures - 1));
  const base = Math.min(MAX_BACKOFF_MS, Math.max(exp, retryAfterMs ?? 0));
  return Math.round(base * (1 + 0.25 * random()));
}

export function parseRetryAfter(value: string | null): number | null {
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const date = Date.parse(value);
  return Number.isNaN(date) ? null : Math.max(0, date - Date.now());
}

// Exported (alongside the `analytics` singleton below) so tests can
// instantiate isolated instances instead of sharing one global's state.
export class AnalyticsClient {
  private config: (AnalyticsConfig & typeof DEFAULTS) | null = null;
  // Events waiting to be sent, oldest first. Entries leave the queue only
  // when a send is acknowledged (2xx), permanently rejected, or has used up
  // its attempts/age budget — never merely because a request was started.
  private queue: QueueEntry[] = [];
  // The batch currently being sent. Still "unacknowledged": included when
  // the queue is persisted so a page death mid-request cannot lose it.
  private inFlight: QueueEntry[] = [];
  // track() calls made before init() (e.g. a child route's effect running
  // before the root layout's): held, then replayed by init() instead of
  // silently dropped.
  private preInit: Array<{ eventName: string; properties?: Record<string, unknown>; at: number }> =
    [];
  private sending = false;
  // True from `pagehide` until the page shows signs of life again: the
  // document is going away (or into the back/forward cache). A request that
  // rejects in this window was most likely cancelled by the teardown, not
  // refused by the network, so it is not evidence that the event failed — see
  // transmit(). pagehide does not guarantee the page really goes away (and
  // pageshow does not always follow), so a stuck flag would swallow genuine
  // failures of a page that is in fact alive; markAlive() is the way out.
  private unloading = false;
  private unloadingSince = 0;
  private failures = 0;
  private retryAt = 0;
  private externalUserId: string | null = null;
  private anonymousId: string | null = null;
  private sessionId: string | null = null;
  private lastActivity = 0;
  private flushTimer: ReturnType<typeof setInterval> | null = null;
  private inited = false;

  init(config: AnalyticsConfig = {}) {
    if (this.inited) return;
    this.config = { ...DEFAULTS, ...config };
    this.inited = true;

    if (typeof window !== "undefined") {
      try {
        const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
        if (raw) {
          const saved = JSON.parse(raw) as { sessionId: string; lastActivity: number };
          if (Date.now() - saved.lastActivity < this.config.sessionTimeoutMs) {
            this.sessionId = saved.sessionId;
            this.lastActivity = saved.lastActivity;
          }
        }
      } catch {
        /* ignore */
      }

      this.anonymousId = this.loadOrCreateAnonymousId();
      const restored = this.restorePersistedQueue();
      this.maybeSendContext();
      const replayed = this.replayPreInit();

      this.flushTimer = setInterval(() => void this.flush(), this.config.flushIntervalMs);
      // `final` flushes (page is going away): persist first, then send with
      // keepalive. pagehide is the one iOS Safari reliably fires.
      window.addEventListener("beforeunload", () => void this.flush(true));
      window.addEventListener("pagehide", () => {
        this.unloading = true;
        this.unloadingSince = Date.now();
        void this.flush(true);
      });
      // Alive again: restored from the back/forward cache, or the tab became
      // visible. (A real navigation never sees either on this document.)
      window.addEventListener("pageshow", () => {
        this.unloading = false;
      });
      window.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "hidden") void this.flush(true);
        else this.unloading = false;
      });
      // Back online: stop waiting out the backoff and send what accumulated.
      window.addEventListener("online", () => {
        this.failures = 0;
        this.retryAt = 0;
        void this.flush();
      });
      // A backlog (restored from a previous page, or tracked before init)
      // is delivered now rather than waiting for the first tick.
      if (restored + replayed > 0) void this.flush();
    } else {
      // SSR/non-browser init (e.g. a route module evaluated on the server):
      // no persistent storage available, fall back to a per-process id so
      // track() never sends an empty anonymous_id. A real browser init
      // always follows and replaces this with the persisted value.
      this.anonymousId = genId();
      this.replayPreInit();
    }
  }

  private replayPreInit(): number {
    const pending = this.preInit.splice(0, this.preInit.length);
    for (const e of pending) this.enqueue(e.eventName, e.properties, e.at);
    return pending.length;
  }

  private loadOrCreateAnonymousId(): string {
    try {
      const existing = window.localStorage.getItem(ANONYMOUS_ID_STORAGE_KEY);
      if (existing) return existing;
    } catch {
      /* ignore, e.g. storage disabled */
    }
    const id = genId();
    try {
      window.localStorage.setItem(ANONYMOUS_ID_STORAGE_KEY, id);
    } catch {
      /* ignore, e.g. storage disabled — id still works for this page load */
    }
    return id;
  }

  // Sends a single, SDK-internal `$context` event (same reserved-`$`
  // convention as `$identify`, see docs/analytics-contract.md's naming
  // convention) carrying device/language/acquisition metadata — once per
  // anonymous_id, not on every track() call, per this feature's "avoid
  // sending the same metadata repeatedly" requirement. Runs as close to
  // session start as possible: called from init(), before the first
  // explicit track() from application code.
  private maybeSendContext() {
    let alreadySentFor: string | null = null;
    try {
      alreadySentFor = window.localStorage.getItem(CONTEXT_SENT_STORAGE_KEY);
    } catch {
      /* ignore */
    }
    if (alreadySentFor && alreadySentFor === this.anonymousId) return;

    const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
    const acquisition = loadOrCreateAcquisition();

    this.track("$context", {
      // Language — see docs/analytics-contract.md's Forbidden properties:
      // this is locale, not personal data.
      browserLanguage: typeof navigator !== "undefined" ? navigator.language : null,
      preferredLanguages:
        typeof navigator !== "undefined" ? [...(navigator.languages ?? [])] : null,
      // Technical environment.
      deviceType: detectDeviceType(ua),
      browser: detectBrowser(ua),
      os: detectOS(ua),
      // Acquisition (first-touch — see loadOrCreateAcquisition above).
      referrer: acquisition.referrer,
      landingPage: acquisition.landingPage,
      utmSource: acquisition.utmSource,
      utmMedium: acquisition.utmMedium,
      utmCampaign: acquisition.utmCampaign,
      utmContent: acquisition.utmContent,
      utmTerm: acquisition.utmTerm,
      // Country/region are deliberately NOT set here — they're derived
      // server-side from Vercel's geo headers in /api/public/track, so no
      // IP address needs to be read or stored client-side.
    });

    try {
      window.localStorage.setItem(CONTEXT_SENT_STORAGE_KEY, this.anonymousId ?? "");
    } catch {
      /* ignore */
    }
  }

  identify(externalUserId: string, traits?: Record<string, unknown>) {
    this.externalUserId = externalUserId;
    if (traits) this.track("$identify", { traits });
  }

  startSession() {
    this.sessionId = genId();
    this.lastActivity = Date.now();
    this.persistSession();
  }

  private persistSession() {
    if (typeof window === "undefined" || !this.sessionId) return;
    try {
      window.sessionStorage.setItem(
        SESSION_STORAGE_KEY,
        JSON.stringify({ sessionId: this.sessionId, lastActivity: this.lastActivity }),
      );
    } catch {
      /* ignore */
    }
  }

  track(eventName: string, properties?: Record<string, unknown>) {
    const now = Date.now();
    if (!this.config) {
      // Not initialised yet: hold the event (with its real timestamp) and
      // replay it from init(). Bounded so a page that never inits can't
      // grow without limit.
      if (this.preInit.length < MAX_PRE_INIT_EVENTS) {
        this.preInit.push({ eventName, properties, at: now });
      }
      return;
    }
    this.enqueue(eventName, properties, now);
    if (this.queue.length >= this.config.batchSize) void this.flush();
  }

  private enqueue(eventName: string, properties: Record<string, unknown> | undefined, now: number) {
    if (!this.config) return;
    // A page that is tracking events while visible is not being torn down.
    // Ignored for a moment after pagehide, so an event tracked by another
    // pagehide handler in the same teardown doesn't clear the flag and turn
    // the dying page's cancelled keepalive request into a "failure" (which
    // would be re-queued and sent again by the next page: a duplicate).
    if (
      this.unloading &&
      typeof document !== "undefined" &&
      document.visibilityState === "visible" &&
      Date.now() - this.unloadingSince >= ALIVE_GRACE_MS
    ) {
      this.unloading = false;
    }
    if (!this.sessionId || now - this.lastActivity > this.config.sessionTimeoutMs) {
      this.startSession();
    }
    this.lastActivity = now;
    this.persistSession();
    this.queue.push({
      event: {
        event_id: genId(),
        external_user_id: this.externalUserId,
        anonymous_id: this.anonymousId ?? genId(),
        event_name: eventName,
        // Defense in depth: no caller can put an invite/reset token (or any
        // URL secret) into analytics, whatever it passes as a property.
        properties: sanitizeProperties(properties),
        session_id: this.sessionId!,
        timestamp: new Date(now).toISOString(),
      },
      attempts: 0,
      solo: false,
    });
    if (this.queue.length > MAX_QUEUE_EVENTS) this.queue.shift();
  }

  // Sends queued events. Resolves when the attempt has been settled; it
  // never rejects. `final` = the page is being hidden/unloaded: unacked
  // events are persisted first, backoff is ignored, and the request uses
  // keepalive so it can outlive the page.
  //
  // The first fetch() call happens synchronously (no await before it), so
  // callers/tests can observe the request immediately after flush().
  flush(final = false): Promise<void> {
    const config = this.config;
    if (!config) return Promise.resolve();
    this.dropExpired();

    if (final) {
      // Offline: a request can't reach the server, so nothing is handed off —
      // everything stays "pending" in storage and is retried by the next page.
      const online = !(typeof navigator !== "undefined" && navigator.onLine === false);
      const batch = online && this.queue.length > 0 ? this.takeBatch() : [];
      // Persisted BEFORE the request, and marked handed-off for what this
      // request carries (see persist()).
      this.persist(batch);
      return batch.length > 0 ? this.transmit(config.endpoint, batch) : Promise.resolve();
    }

    if (this.queue.length === 0) return Promise.resolve();
    if (this.sending) return Promise.resolve();
    if (Date.now() < this.retryAt) return Promise.resolve();
    // Offline: wait for the `online` event instead of burning attempts.
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      return Promise.resolve();
    }

    const batch = this.takeBatch();
    this.sending = true;
    return this.transmit(config.endpoint, batch).finally(() => {
      this.sending = false;
      // Keep draining without waiting for the next timer tick: the rest of a
      // backlog bigger than one batch, and a rejected batch being isolated
      // one event at a time. Stops by itself — a retryable failure sets
      // retryAt in the future, and every other outcome shrinks the queue.
      if (this.queue.length > 0 && Date.now() >= this.retryAt) void this.flush();
    });
  }

  // Events not worth sending any more (older than MAX_EVENT_AGE_MS) are
  // dropped wherever they sit — including ones that were never retried but
  // waited out a long offline period.
  private dropExpired() {
    const now = Date.now();
    const kept = this.queue.filter((e) => now - Date.parse(e.event.timestamp) < MAX_EVENT_AGE_MS);
    if (kept.length !== this.queue.length) this.queue = kept;
  }

  private takeBatch(): QueueEntry[] {
    let n = 0;
    while (n < this.queue.length && n < MAX_BATCH_EVENTS && !this.queue[n]?.solo) n++;
    // A solo event at the front is sent alone.
    if (n === 0) n = 1;
    return this.queue.splice(0, n);
  }

  private async transmit(endpoint: string, batch: QueueEntry[]): Promise<void> {
    this.inFlight.push(...batch);
    const payload = JSON.stringify({ events: batch.map((e) => e.event) });
    let outcome: SendOutcome;
    let retryAfterMs: number | null = null;
    let unknown = false;
    try {
      if (typeof fetch === "function") {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: payload,
          keepalive: true,
        });
        outcome = classifyHttpStatus(res.status);
        retryAfterMs = parseRetryAfter(res.headers?.get?.("retry-after") ?? null);
      } else if (typeof navigator !== "undefined" && navigator.sendBeacon) {
        // Fallback for engines without fetch/keepalive only. A `true` return
        // means the browser queued the request, NOT that the server stored
        // the events — it is the best signal available here, so it counts
        // as delivered; `false` is a refusal and is retried.
        outcome = navigator.sendBeacon(endpoint, new Blob([payload], { type: "application/json" }))
          ? "ok"
          : "retry";
      } else {
        outcome = "retry";
      }
    } catch {
      // Network error. Ambiguous (the server may have stored the request):
      // retried anyway — at-least-once; event_id lets a duplicate be spotted.
      // Except while the page is unloading: then the rejection is how a
      // navigation/reload tears down a keepalive request that is still on its
      // way, which says nothing about whether it arrives.
      outcome = "retry";
      unknown = this.unloading;
    }
    this.inFlight = this.inFlight.filter((e) => !batch.includes(e));
    // Unknown outcome: leave the persisted copy exactly as it is — handed off.
    // Re-queueing it as pending is what made the next page resend it.
    if (unknown) return;
    this.settle(batch, outcome, retryAfterMs);
  }

  private settle(batch: QueueEntry[], outcome: SendOutcome, retryAfterMs: number | null) {
    const ids = new Set(batch.map((e) => e.event.event_id));

    if (outcome === "ok") {
      this.failures = 0;
      this.retryAt = 0;
      this.unpersist(ids);
      return;
    }

    if (outcome === "permanent") {
      this.unpersist(ids);
      if (batch.length === 1) return; // the offending event itself: drop it
      // We can't tell which event the server rejected, so split the batch:
      // each event is retried alone, and only the invalid one is dropped.
      // No attempt is charged — the events aren't failing, one is invalid.
      this.requeueFront(batch.map((e) => ({ ...e, solo: true })));
      return;
    }

    // Retryable (429, 5xx, 408, network error): back off, charge an attempt,
    // keep what is still within its attempt and age budget.
    this.failures += 1;
    this.retryAt = Date.now() + backoffDelayMs(this.failures, retryAfterMs);
    const now = Date.now();
    const keep = batch
      .map((e) => ({ ...e, attempts: e.attempts + 1 }))
      .filter(
        (e) => e.attempts < MAX_ATTEMPTS && now - Date.parse(e.event.timestamp) < MAX_EVENT_AGE_MS,
      );
    this.requeueFront(keep);
    this.persist();
    // Events that exhausted their budget must not stay in storage either.
    const gone = batch.filter((e) => !keep.some((k) => k.event.event_id === e.event.event_id));
    if (gone.length > 0) this.unpersist(new Set(gone.map((e) => e.event.event_id)));
  }

  // Failed events go back in front of anything tracked since, so they keep
  // their place in line.
  private requeueFront(entries: QueueEntry[]) {
    this.queue.unshift(...entries);
    if (this.queue.length > MAX_QUEUE_EVENTS) {
      this.queue.splice(0, this.queue.length - MAX_QUEUE_EVENTS);
    }
  }

  // --- local persistence --------------------------------------------------
  // Bounded (MAX_PERSISTED_EVENTS / MAX_PERSISTED_BYTES), written only when
  // events are at risk (page hiding, a failed send) and cleared on ack, so
  // the common healthy path never touches storage. Any storage error just
  // means no persistence — events are still held in memory.

  private readPersisted(): Array<{ e: QueuedEvent; a: number; h?: 1 }> {
    try {
      const raw = window.localStorage.getItem(QUEUE_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as { entries?: unknown };
      if (!Array.isArray(parsed.entries)) return [];
      const now = Date.now();
      return parsed.entries.filter((x): x is { e: QueuedEvent; a: number; h?: 1 } => {
        const e = (x as { e?: QueuedEvent } | null)?.e;
        const a = (x as { a?: unknown } | null)?.a;
        return (
          !!e &&
          typeof e.event_id === "string" &&
          typeof e.event_name === "string" &&
          typeof e.session_id === "string" &&
          typeof e.anonymous_id === "string" &&
          typeof e.timestamp === "string" &&
          typeof a === "number" &&
          a < MAX_ATTEMPTS &&
          now - Date.parse(e.timestamp) < MAX_EVENT_AGE_MS
        );
      });
    } catch {
      return [];
    }
  }

  private writePersisted(entries: Array<{ e: QueuedEvent; a: number; h?: 1 }>) {
    try {
      if (entries.length === 0) {
        window.localStorage.removeItem(QUEUE_STORAGE_KEY);
        return;
      }
      let kept = entries.slice(-MAX_PERSISTED_EVENTS);
      let json = JSON.stringify({ v: 1, entries: kept });
      while (json.length > MAX_PERSISTED_BYTES && kept.length > 1) {
        kept = kept.slice(Math.ceil(kept.length / 4)); // drop the oldest quarter
        json = JSON.stringify({ v: 1, entries: kept });
      }
      window.localStorage.setItem(QUEUE_STORAGE_KEY, json);
    } catch {
      /* storage disabled or full — memory-only delivery */
    }
  }

  // Merges with what another tab may already have persisted instead of
  // overwriting it, de-duplicated by event_id.
  //
  // Each persisted event is in one of two durable states:
  //  - pending (no `h`): known NOT to have left the device, or known to have
  //    failed. The next page sends it.
  //  - handed off (`h: 1`): a request carrying it was issued (every request
  //    is keepalive, so it outlives the page) but its outcome is unknown. The
  //    next page does NOT resend it — that is what used to duplicate every
  //    event queued shortly before a page was closed. See
  //    restorePersistedQueue() and docs/analytics-delivery.md for the loss
  //    this trades for.
  // Handed off = what is already in flight plus `handOff` (the batch about to
  // be sent by a final flush). A later failure the page lives to see
  // (settle) re-persists the event as pending, because then the outcome is
  // known.
  private persist(handOff: QueueEntry[] = []) {
    if (typeof window === "undefined") return;
    const mine: Array<{ e: QueuedEvent; a: number; h?: 1 }> = [
      ...this.inFlight.map((x) => ({ e: x.event, a: x.attempts, h: 1 as const })),
      ...handOff.map((x) => ({ e: x.event, a: x.attempts, h: 1 as const })),
      ...this.queue.map((x) => ({ e: x.event, a: x.attempts })),
    ];
    if (mine.length === 0) return;
    const byId = new Map<string, { e: QueuedEvent; a: number; h?: 1 }>();
    for (const x of this.readPersisted()) byId.set(x.e.event_id, x);
    for (const x of mine) byId.set(x.e.event_id, x);
    const merged = [...byId.values()].sort((a, b) => a.e.timestamp.localeCompare(b.e.timestamp));
    this.writePersisted(merged);
  }

  private unpersist(ids: Set<string>) {
    if (typeof window === "undefined" || ids.size === 0) return;
    const existing = this.readPersisted();
    if (existing.length === 0) return;
    const remaining = existing.filter((x) => !ids.has(x.e.event_id));
    if (remaining.length !== existing.length) this.writePersisted(remaining);
  }

  // Takes over events a previous page/tab left behind. The key is cleared
  // as it is read, so two tabs initialising together don't both send them.
  //
  // Only PENDING events are sent again. Handed-off ones are dropped: a
  // request carrying them was already issued, and the common case is that it
  // reached the server — resending would duplicate it (the original D1). The
  // cost: if that request then failed after its page was gone (network lost
  // at that instant, a 5xx/429 nobody read), those events are lost. A
  // client cannot tell the two apart without a server acknowledgement.
  private restorePersistedQueue(): number {
    const stored = this.readPersisted();
    try {
      window.localStorage.removeItem(QUEUE_STORAGE_KEY);
    } catch {
      /* ignore */
    }
    const restored = stored.filter((x) => x.h !== 1);
    if (restored.length === 0) return 0;
    restored.sort((a, b) => a.e.timestamp.localeCompare(b.e.timestamp));
    this.requeueFront(restored.map((x) => ({ event: x.e, attempts: x.a, solo: false })));
    return restored.length;
  }

  // Called on logout. Clears the identified user AND rotates anonymous_id —
  // a shared device's next visitor must not inherit the previous user's
  // anonymous trail. Past events keep their original anonymous_id/
  // external_user_id; this only affects what gets attached going forward.
  // Acquisition (first-touch referrer/UTM) is NOT cleared — it describes
  // how this device/browser originally arrived, which stays true across a
  // login/logout cycle.
  reset() {
    this.externalUserId = null;
    this.sessionId = null;
    this.lastActivity = 0;
    this.anonymousId = typeof window !== "undefined" ? genId() : null;
    if (typeof window !== "undefined") {
      try {
        window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
      } catch {
        /* ignore */
      }
      try {
        window.localStorage.setItem(ANONYMOUS_ID_STORAGE_KEY, this.anonymousId!);
      } catch {
        /* ignore */
      }
    }
  }
}

export const analytics = new AnalyticsClient();
