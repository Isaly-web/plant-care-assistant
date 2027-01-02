import type { WeatherSnapshot } from "@/types/domain";

/** Only today's snapshots: an older one must never be presented as tonight's weather. */
export function todaysWeather(
  snapshots: Map<string, WeatherSnapshot>,
  today: string,
): Map<string, WeatherSnapshot> {
  return new Map([...snapshots].filter(([, s]) => s.forecastDate === today));
}

/** Gives up on a promise that neither resolves nor rejects in time. */
export function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("timeout")), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}
