import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import type { PlantWithSpecies, WeatherSnapshot } from "@/types/domain";
import {
  fetchLatestWeatherByLocation,
  refreshWeatherForLocation,
} from "@/services/weatherSnapshotService";
import { todayDateOnly } from "@/lib/date";
import { combineLoads } from "@/lib/load-state";
import { todaysWeather, withTimeout } from "@/lib/weather-freshness";
import { queryKeys } from "./queries";

const DEFAULT_OUTDOOR_LOCATION = "Utomhus";

export function weatherLocationForPlant(plant: PlantWithSpecies): string {
  return plant.location?.trim() || DEFAULT_OUTDOOR_LOCATION;
}

/** How long the page waits for weather before it is shown without frost advice. */
const WEATHER_TIMEOUT_MS = 8000;

/**
 * Ensures every outdoor location among the user's plants has a fresh (today's)
 * mocked weather snapshot cached in the DB, then returns location -> snapshot.
 *
 * Weather is optional: a location whose weather can't be read or saved is left out
 * of the map, and isLoading still ends.
 */
export function useWeatherForPlants(plants: PlantWithSpecies[]) {
  const queryClient = useQueryClient();
  const today = todayDateOnly();
  const cachedQuery = useQuery({
    queryKey: queryKeys.weather,
    queryFn: () => withTimeout(fetchLatestWeatherByLocation(), WEATHER_TIMEOUT_MS),
  });
  const cachedLoad = combineLoads(cachedQuery);

  const weatherByLocation = useMemo(
    () => todaysWeather(cachedQuery.data ?? new Map<string, WeatherSnapshot>(), today),
    [cachedQuery.data, today],
  );

  // A stable string, so the effect runs when the set of locations changes and not on every render.
  const staleKey = useMemo(() => {
    const locations = plants
      .filter((p) => p.indoorOutdoor === "outdoor")
      .map(weatherLocationForPlant)
      .filter((location) => !weatherByLocation.has(location));
    return locations.length > 0 ? JSON.stringify([...new Set(locations)].sort()) : null;
  }, [plants, weatherByLocation]);

  const canRefresh = cachedQuery.data !== undefined;
  /** The stale locations that have been tried, whether or not it worked. */
  const [triedKey, setTriedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!canRefresh || staleKey === null) return;
    let cancelled = false;
    async function refresh(locations: string[]) {
      await Promise.allSettled(
        locations.map((loc) => withTimeout(refreshWeatherForLocation(loc), WEATHER_TIMEOUT_MS)),
      );
      if (cancelled) return;
      await queryClient.invalidateQueries({ queryKey: queryKeys.weather });
      if (!cancelled) setTriedKey(staleKey);
    }
    void refresh(JSON.parse(staleKey) as string[]);
    return () => {
      cancelled = true;
    };
  }, [canRefresh, staleKey, queryClient]);

  const isRefreshing = canRefresh && staleKey !== null && triedKey !== staleKey;
  return { weatherByLocation, isLoading: cachedLoad.isLoading || isRefreshing };
}
