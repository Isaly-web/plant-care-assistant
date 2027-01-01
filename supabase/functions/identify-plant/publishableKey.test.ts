import { describe, expect, it } from "vitest";
import { publishableKey } from "./publishableKey.ts";

describe("publishableKey", () => {
  it("prefers the default key", () => {
    const keys = JSON.stringify({ web: "sb_publishable_web", default: "sb_publishable_default" });
    expect(publishableKey(keys)).toBe("sb_publishable_default");
  });
  it("falls back to another publishable key", () => {
    expect(publishableKey(JSON.stringify({ web: "sb_publishable_web" }))).toBe(
      "sb_publishable_web",
    );
  });
  it.each([
    ["nothing configured", undefined],
    ["unreadable JSON", "{"],
    ["null", "null"],
    ["no keys", "{}"],
    ["a secret key", JSON.stringify({ default: "sb_secret_x" })],
  ])("returns null for %s", (_name, keys) => expect(publishableKey(keys)).toBeNull());
});
