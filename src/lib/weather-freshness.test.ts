import { describe, it, expect } from "vitest";
import { todaysWeather, withTimeout } from "@/lib/weather-freshness";
import type { WeatherSnapshot } from "@/types/domain";

const snapshot = (location: string, forecastDate: string) =>
  ({ location, forecastDate }) as WeatherSnapshot;

describe("todaysWeather", () => {
  it("drops snapshots from earlier days", () => {
    const all = new Map([
      ["Altan", snapshot("Altan", "2027-01-02")],
      ["Balkong", snapshot("Balkong", "2027-01-01")],
    ]);
    expect([...todaysWeather(all, "2027-01-02").keys()]).toEqual(["Altan"]);
  });
});

describe("withTimeout", () => {
  it("passes the result through", async () => {
    await expect(withTimeout(Promise.resolve(1), 1000)).resolves.toBe(1);
  });

  it("rejects when nothing happens in time", async () => {
    await expect(withTimeout(new Promise(() => {}), 5)).rejects.toThrow("timeout");
  });
});
