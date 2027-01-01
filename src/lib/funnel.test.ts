import { describe, expect, it } from "vitest";
import { claimMilestone } from "./funnel";

function store() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => m.set(k, v),
  };
}

describe("claimMilestone", () => {
  const base = { milestone: "first_core_action" as const, userId: "u1" };

  it("is sent once per user, and only when reached", () => {
    const storage = store();
    expect(claimMilestone({ ...base, reached: false, storage })).toBe(false);
    expect(claimMilestone({ ...base, reached: true, storage })).toBe(true);
    expect(claimMilestone({ ...base, reached: true, storage })).toBe(false);
    expect(claimMilestone({ ...base, userId: "u2", reached: true, storage })).toBe(true);
  });

  it("works when storage is unavailable or throws", () => {
    expect(claimMilestone({ ...base, reached: true, storage: null })).toBe(true);
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(claimMilestone({ ...base, reached: true, storage: broken })).toBe(true);
  });
});
