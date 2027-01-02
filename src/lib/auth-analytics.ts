// Decides which analytics events (if any) a Supabase `SIGNED_IN` auth event
// should produce — see __root.tsx's onAuthStateChange.
//
// The problem this solves: supabase-js emits `SIGNED_IN` not only when a
// user actually signs in, but also every time it *restores* an existing
// session — on page load, when the tab becomes visible again, and when
// another tab signs in (auth-js GoTrueClient `_recoverAndRefresh`). Treating
// every `SIGNED_IN` as a login inflated `login_completed` (129 events for 5
// users in production) and could re-fire registration events.
//
// A real sign-in creates a NEW auth session; a restore re-announces the SAME
// one. So each `SIGNED_IN` is reduced to a "login key" identifying the
// session it belongs to, and is tracked only if
//   1. that key has not been seen before on this device (localStorage, shared
//      by all tabs, with an in-memory fallback if storage is unavailable), and
//   2. the session was issued just now (see isFreshSignIn) — so a session
//      that was merely already there when this code first ran (e.g. right
//      after this fix is deployed, or after storage was cleared) is recorded
//      but not counted as a login.
//
// Email/password, Google OAuth, the email-confirmation link and a sign-in on
// the invite page all go through this one path; call sites no longer track
// `login_completed` themselves, so none can double-count.

export type AuthSessionLike = {
  access_token?: string | null;
  user: {
    id: string;
    created_at: string;
    last_sign_in_at?: string | null;
    app_metadata?: { provider?: string | null } | null;
  };
};

export type KeyValueStore = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

export type AuthAnalyticsEvent = {
  event: "signup_completed" | "login_completed";
  properties: Record<string, unknown>;
};

const LOGIN_KEY_PREFIX = "__ah_login:";
const REGISTERED_KEY_PREFIX = "__ah_registered:";

// How close a session's issue time must be to its sign-in time to count as
// "just signed in": a token that has been refreshed (after ~1 h) was issued
// well after the sign-in, so it is a restored session.
const FRESH_IAT_WINDOW_MS = 60_000;
// Second check against the device clock, with generous slack for clock skew
// (a real sign-in is "now"; a session first seen days later is not). It
// also bounds the one case iat can't rule out — a session under an hour old
// that this code is seeing for the first time. Trade-off, deliberately: a
// device clock more than this far off makes a real sign-in be missed rather
// than a restore be counted.
const FRESH_CLOCK_WINDOW_MS = 15 * 60_000;
// Used instead of the iat check when the token can't be decoded.
const FRESH_CLOCK_ONLY_WINDOW_MS = 5 * 60_000;
// A Google account whose created_at and last_sign_in_at are this close is
// being created by this very sign-in.
const NEW_ACCOUNT_WINDOW_MS = 10_000;

// In-memory twin of the localStorage markers, used when storage throws
// (private mode, blocked). Keeps same-page duplicates (tab refocus) out even
// without storage; a reload then relies on the freshness check alone.
const memoryLoginKeys = new Map<string, string>();
const memoryRegistered = new Set<string>();

function decodeJwtPayload(token: string | null | undefined): Record<string, unknown> | null {
  if (!token) return null;
  try {
    const part = token.split(".")[1];
    if (!part) return null;
    const b64 = part.replace(/-/g, "+").replace(/_/g, "/");
    const json = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
    const parsed = JSON.parse(json);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

// Identifies the auth session. Supabase puts a per-session `session_id` in
// the access token; it is stable across token refreshes and changes on every
// real sign-in. `last_sign_in_at` is the equivalent for older tokens.
export function getLoginKey(session: AuthSessionLike): string {
  const sessionId = decodeJwtPayload(session.access_token)?.session_id;
  const marker =
    typeof sessionId === "string" && sessionId
      ? sessionId
      : (session.user.last_sign_in_at ?? session.user.created_at);
  return `${session.user.id}:${marker}`;
}

export function isFreshSignIn(session: AuthSessionLike, nowMs: number): boolean {
  const signedInAt = Date.parse(session.user.last_sign_in_at ?? session.user.created_at);
  if (Number.isNaN(signedInAt)) return false;
  const iat = decodeJwtPayload(session.access_token)?.iat;
  if (typeof iat === "number") {
    return (
      Math.abs(iat * 1000 - signedInAt) <= FRESH_IAT_WINDOW_MS &&
      Math.abs(nowMs - signedInAt) <= FRESH_CLOCK_WINDOW_MS
    );
  }
  return Math.abs(nowMs - signedInAt) <= FRESH_CLOCK_ONLY_WINDOW_MS;
}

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
    /* ignore — the in-memory marker still covers this page */
  }
}

// Returns the analytics events for a `SIGNED_IN`, or [] when it is a
// restored session / a repeat. Marks the login as seen as a side effect —
// before returning, and synchronously, so a second tab handling the same
// broadcast `SIGNED_IN` finds the marker.
export function decideSignedInAnalytics(params: {
  session: AuthSessionLike;
  nowMs: number;
  storage: KeyValueStore | null;
  pathname?: string | null;
}): AuthAnalyticsEvent[] {
  const { session, nowMs, storage, pathname } = params;
  const userId = session.user.id;
  const provider = session.user.app_metadata?.provider;
  if (!userId || !provider) return [];

  const key = getLoginKey(session);
  const loginKeyName = LOGIN_KEY_PREFIX + userId;
  if (safeGet(storage, loginKeyName) === key || memoryLoginKeys.get(userId) === key) return [];

  // Unseen: claim it now, whatever the verdict below.
  memoryLoginKeys.set(userId, key);
  safeSet(storage, loginKeyName, key);

  if (!isFreshSignIn(session, nowMs)) return [];

  // Sign-ins on /invite/<token> (including the email-confirmation link,
  // which redirects back there) are tagged, so they can be told apart from
  // ordinary logins. The token itself is never read here.
  const props: Record<string, unknown> = { method: provider };
  if (pathname?.startsWith("/invite/")) props.via = "invite";

  if (provider === "email") {
    // Email sign-up is tracked as signup_completed when the form is submitted
    // (auth.tsx), before the account is confirmed — so a
    // SIGNED_IN here is the login, never a second registration.
    return [{ event: "login_completed", properties: props }];
  }

  // OAuth redirects away before any call site can learn the outcome, so
  // this is the only signal. A brand new account's created_at and
  // last_sign_in_at land within seconds of each other. Because this runs
  // once per real sign-in (the dedupe above), the heuristic can no longer
  // misfire on later restores; the per-user marker additionally guarantees
  // at most one registration per user per device.
  const createdMs = Date.parse(session.user.created_at);
  const lastMs = Date.parse(session.user.last_sign_in_at ?? session.user.created_at);
  const looksNew = Math.abs(lastMs - createdMs) < NEW_ACCOUNT_WINDOW_MS;
  const registeredKey = REGISTERED_KEY_PREFIX + userId;
  const alreadyRegistered = safeGet(storage, registeredKey) === "1" || memoryRegistered.has(userId);
  if (looksNew && !alreadyRegistered) {
    memoryRegistered.add(userId);
    safeSet(storage, registeredKey, "1");
    return [{ event: "signup_completed", properties: props }];
  }
  return [{ event: "login_completed", properties: props }];
}

// Test hook: the in-memory markers are module state.
export function resetAuthAnalyticsMemory(): void {
  memoryLoginKeys.clear();
  memoryRegistered.clear();
}
