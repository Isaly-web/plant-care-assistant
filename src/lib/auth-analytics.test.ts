import { beforeEach, describe, expect, it } from "vitest";
import {
  decideSignedInAnalytics,
  resetAuthAnalyticsMemory,
  type AuthSessionLike,
  type KeyValueStore,
} from "./auth-analytics";

function memoryStore(): KeyValueStore {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
}

function session(provider: string, createdAt: string, lastSignInAt: string): AuthSessionLike {
  return {
    user: {
      id: "u1",
      created_at: createdAt,
      last_sign_in_at: lastSignInAt,
      app_metadata: { provider },
    },
  };
}

const NOW = Date.parse("2026-11-06T10:00:00Z");
const justNow = "2026-11-06T10:00:00Z";

describe("decideSignedInAnalytics", () => {
  beforeEach(() => resetAuthAnalyticsMemory());

  it("tracks a fresh email sign-in as login_completed", () => {
    const out = decideSignedInAnalytics({
      session: session("email", "2026-10-01T00:00:00Z", justNow),
      nowMs: NOW,
      storage: memoryStore(),
    });
    expect(out).toEqual([{ event: "login_completed", properties: { method: "email" } }]);
  });

  it("tracks a brand-new OAuth account as signup_completed, once", () => {
    const storage = memoryStore();
    const s = session("google", justNow, justNow);
    expect(decideSignedInAnalytics({ session: s, nowMs: NOW, storage })[0]?.event).toBe(
      "signup_completed",
    );
    expect(decideSignedInAnalytics({ session: s, nowMs: NOW, storage })).toEqual([]);
  });

  it("does not count a restored (old) session as a login", () => {
    const out = decideSignedInAnalytics({
      session: session("email", "2026-09-01T00:00:00Z", "2026-09-02T00:00:00Z"),
      nowMs: NOW,
      storage: memoryStore(),
    });
    expect(out).toEqual([]);
  });
});
