import { describe, it, expect } from "vitest";
import { maskSensitiveUrl, sanitizeProperties } from "./analytics-sanitize";

describe("maskSensitiveUrl", () => {
  it("masks the token in /invite/<token> but keeps the page type", () => {
    expect(maskSensitiveUrl("/invite/vr62B4TicxVBoSBqYEOCyLmE2pv")).toBe("/invite/:token");
    expect(maskSensitiveUrl("/invite/abc?utm_source=mail#frag")).toBe("/invite/:token");
    expect(maskSensitiveUrl("https://coop.example/invite/abc")).toBe(
      "https://coop.example/invite/:token",
    );
  });

  it("reduces any /reset-password URL to the page type", () => {
    expect(maskSensitiveUrl("/reset-password")).toBe("/reset-password");
    expect(maskSensitiveUrl("/reset-password?code=abc&type=recovery")).toBe("/reset-password");
    expect(maskSensitiveUrl("/reset-password#access_token=xyz&type=recovery")).toBe(
      "/reset-password",
    );
    expect(maskSensitiveUrl("https://coop.example/reset-password/x?token=1")).toBe(
      "https://coop.example/reset-password",
    );
  });

  it("removes credential query params elsewhere and drops fragments, keeping other params", () => {
    expect(maskSensitiveUrl("/auth?token=abc&utm_source=newsletter")).toBe(
      "/auth?utm_source=newsletter",
    );
    expect(maskSensitiveUrl("/app?code=1")).toBe("/app");
    expect(maskSensitiveUrl("/app#access_token=1&refresh_token=2")).toBe("/app");
  });

  it("returns harmless URLs byte-for-byte unchanged", () => {
    for (const v of [
      "/",
      "/app/honor",
      "/priser?plan=pro",
      "https://www.google.com/search?q=honskoll",
      "https://www.google.com/",
    ]) {
      expect(maskSensitiveUrl(v)).toBe(v);
    }
  });

  it("leaves non-URL strings alone", () => {
    expect(maskSensitiveUrl("hello world")).toBe("hello world");
    expect(maskSensitiveUrl("")).toBe("");
    expect(maskSensitiveUrl("invite/abc")).toBe("invite/abc");
  });

  it("is case-insensitive on the path and survives odd input", () => {
    expect(maskSensitiveUrl("/INVITE/abc")).toBe("/invite/:token");
    expect(() => maskSensitiveUrl("//")).not.toThrow();
    expect(maskSensitiveUrl("/invite/a b%zz")).toContain(":token");
  });
});

describe("sanitizeProperties", () => {
  it("masks URL-valued properties at any depth and leaves the rest", () => {
    const out = sanitizeProperties({
      landingPage: "/invite/SECRET",
      referrer: "https://x.example/reset-password?code=abc",
      count: 3,
      flag: true,
      note: "free text /invite/ is only masked when it is URL-shaped",
      nested: { path: "/invite/SECRET2", list: ["/reset-password?token=1", "plain"] },
    })!;
    expect(out.landingPage).toBe("/invite/:token");
    expect(out.referrer).toBe("https://x.example/reset-password");
    expect(out.count).toBe(3);
    expect(out.flag).toBe(true);
    expect((out.nested as { path: string; list: string[] }).path).toBe("/invite/:token");
    expect((out.nested as { path: string; list: string[] }).list).toEqual([
      "/reset-password",
      "plain",
    ]);
    expect(JSON.stringify(out)).not.toContain("SECRET");
  });

  it("handles missing properties", () => {
    expect(sanitizeProperties(undefined)).toBeUndefined();
    expect(sanitizeProperties(null)).toBeUndefined();
    expect(sanitizeProperties({})).toEqual({});
  });
});
