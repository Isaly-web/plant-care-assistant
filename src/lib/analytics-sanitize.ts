// Masks secrets that can appear in URL-shaped analytics values.
//
// Shared by the browser SDK (analytics-sdk.ts) and the /api/public/track
// proxy so a token never reaches Analytics Hub even if one side is bypassed
// (an old cached client, a hand-crafted request). Pure and dependency-free —
// the public landing demo imports the SDK, so nothing here may touch
// Supabase or other backend code.
//
// What is masked, and why:
//  - /invite/<token>      -> /invite/:token   (single-use invite secret)
//  - /reset-password...   -> /reset-password  (recovery params; the page
//                            type is kept, everything after it is dropped)
//  - query params that carry credentials (token, code, access_token, ...)
//  - the URL fragment, which is where Supabase puts access/refresh tokens
// Everything else (host, ordinary paths, UTM/search params) is preserved so
// a masked value still says what kind of page was visited.

const INVITE_PATH = /^\/invite\/[^/?#]+/i;
const RESET_PATH = /^\/reset-password(?:[/?#].*)?$/i;

const SENSITIVE_PARAMS = new Set([
  "token",
  "token_hash",
  "access_token",
  "refresh_token",
  "id_token",
  "provider_token",
  "code",
  "otp",
  "key",
  "secret",
  "password",
  "apikey",
  "api_key",
]);

// Property keys whose string values are URLs or paths. Used for the generic
// sweep in sanitizeProperties; values under other keys are only touched if
// they look like a URL/path themselves (see looksLikeUrl).
const URL_KEYS = new Set(["landingPage", "referrer", "url", "href", "path", "page", "from", "to"]);

const PLACEHOLDER_BASE = "http://placeholder.invalid";

function looksLikeUrl(value: string): boolean {
  return /^(https?:)?\/\//i.test(value) || value.startsWith("/");
}

// Returns the input unchanged when nothing sensitive was found, so callers
// that compare against an original string (and existing stored values) keep
// byte-for-byte equality for harmless URLs.
export function maskSensitiveUrl(value: string): string {
  const trimmed = value.trim();
  if (!trimmed || !looksLikeUrl(trimmed)) return value;

  const isAbsolute = /^(https?:)?\/\//i.test(trimmed);
  let url: URL;
  try {
    url = new URL(trimmed, PLACEHOLDER_BASE);
  } catch {
    // Unparseable but path-shaped: fall back to a string-level mask so a
    // token can never slip through just because URL() rejected the input.
    return trimmed
      .replace(/\/invite\/[^/?#]+/gi, "/invite/:token")
      .replace(/\/reset-password[^\s]*/gi, "/reset-password");
  }

  let changed = false;
  let pathname = url.pathname;

  if (INVITE_PATH.test(pathname)) {
    pathname = pathname.replace(INVITE_PATH, "/invite/:token");
    changed = true;
  }
  if (RESET_PATH.test(pathname) && pathname !== "/reset-password") {
    pathname = "/reset-password";
    changed = true;
  }
  const onResetPage = pathname === "/reset-password" && RESET_PATH.test(url.pathname);
  const onInvitePage = pathname.startsWith("/invite/");

  let search = url.search;
  if (onResetPage || onInvitePage) {
    // Nothing after the page type on these is analytics-relevant.
    if (search) changed = true;
    search = "";
  } else if (search) {
    const params = new URLSearchParams(search);
    for (const key of [...params.keys()]) {
      if (SENSITIVE_PARAMS.has(key.toLowerCase())) {
        params.delete(key);
        changed = true;
      }
    }
    search = params.toString() ? `?${params.toString()}` : "";
  }

  if (url.hash) changed = true;

  if (!changed) return value;

  const rebuilt = `${pathname}${search}`;
  if (!isAbsolute) return rebuilt;
  return `${url.origin}${rebuilt}`.replace(PLACEHOLDER_BASE, "");
}

function sanitizeValue(key: string, value: unknown, depth: number): unknown {
  if (typeof value === "string") {
    return URL_KEYS.has(key) || looksLikeUrl(value) ? maskSensitiveUrl(value) : value;
  }
  if (depth >= 3) return value;
  if (Array.isArray(value)) return value.map((v) => sanitizeValue(key, v, depth + 1));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = sanitizeValue(k, v, depth + 1);
    }
    return out;
  }
  return value;
}

export function sanitizeProperties(
  properties: Record<string, unknown> | undefined | null,
): Record<string, unknown> | undefined {
  if (!properties) return undefined;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(properties)) out[k] = sanitizeValue(k, v, 0);
  return out;
}
