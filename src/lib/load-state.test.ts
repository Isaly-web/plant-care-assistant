import { describe, it, expect, vi } from "vitest";
import { combineLoads, mergeLoads, type LoadableQuery } from "@/lib/load-state";

function query(overrides: Partial<LoadableQuery> = {}): LoadableQuery {
  return { data: [], isError: false, fetchStatus: "idle", refetch: vi.fn(), ...overrides };
}
const loading = () => query({ data: undefined, fetchStatus: "fetching" });
const failed = () => query({ data: undefined, isError: true });

describe("combineLoads", () => {
  it("is ready when every query has data, also when a list is empty", () => {
    expect(combineLoads(query(), query())).toMatchObject({ isLoading: false, isFailed: false });
  });

  it("is loading until every query has data", () => {
    expect(combineLoads(query(), loading())).toMatchObject({ isLoading: true, isFailed: false });
  });

  it("fails as soon as one query fails, without waiting for the others", () => {
    expect(combineLoads(loading(), failed())).toMatchObject({ isLoading: false, isFailed: true });
  });

  it("fails when a query waits for the network without data", () => {
    const paused = query({ data: undefined, fetchStatus: "paused" });
    expect(combineLoads(paused)).toMatchObject({ isLoading: false, isFailed: true });
  });

  it("keeps showing earlier data when a refresh fails", () => {
    expect(combineLoads(query({ isError: true }))).toMatchObject({ isFailed: false });
  });

  it("retries only what failed", () => {
    const ok = query();
    const bad = failed();
    combineLoads(ok, bad).retry();
    expect(bad.refetch).toHaveBeenCalledOnce();
    expect(ok.refetch).not.toHaveBeenCalled();
  });
});

describe("mergeLoads", () => {
  it("fails when one part fails, even while another is loading", () => {
    const merged = mergeLoads(combineLoads(loading()), combineLoads(failed()));
    expect(merged).toMatchObject({ isLoading: false, isFailed: true });
  });

  it("retries the failed part", () => {
    const bad = failed();
    mergeLoads(combineLoads(query()), combineLoads(bad)).retry();
    expect(bad.refetch).toHaveBeenCalledOnce();
  });
});
