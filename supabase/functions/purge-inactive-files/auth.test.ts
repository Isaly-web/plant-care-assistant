import { describe, expect, it } from "vitest";
import { authorizedSecretKey } from "./auth.ts";

const KEY = "sb_secret_one";
const KEYS = JSON.stringify({ api_key: KEY, other: "sb_secret_two" });

describe("authorizedSecretKey", () => {
  it.each([KEY, "sb_secret_two"])("accepts the project's secret key %s", async (key) => {
    expect(await authorizedSecretKey(key, KEYS)).toBe(key);
  });
  it.each([
    ["no header", null, KEYS],
    ["an unknown secret key", "sb_secret_three", KEYS],
    ["a publishable key", "sb_publishable_x", JSON.stringify({ a: "sb_publishable_x" })],
    ["a legacy JWT key", "a.b.c", JSON.stringify({ a: "a.b.c" })],
    ["no configured keys", KEY, undefined],
    ["unreadable configured keys", KEY, "{"],
    ["null configured keys", KEY, "null"],
  ])("refuses %s", async (_name, header, keys) =>
    expect(await authorizedSecretKey(header, keys)).toBeNull(),
  );
});
