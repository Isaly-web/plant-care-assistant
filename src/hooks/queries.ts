import { useQuery } from "@tanstack/react-query";
import { fetchPlants, toPlantWithSpecies } from "@/services/plantService";
import { fetchAllSpecies } from "@/services/speciesService";
import { fetchAllCareTasks, fetchCareTasksForPlant } from "@/services/careTaskService";
import { fetchAllHarvests, fetchHarvestsForPlant } from "@/services/harvestService";
import { fetchLatestWeatherByLocation } from "@/services/weatherSnapshotService";
import { fetchNotifications } from "@/services/notificationService";
import { fetchPlantDiagnoses } from "@/services/plantDiagnosisService";
import type { PlantWithSpecies } from "@/types/domain";
import { combineLoads, type LoadState } from "@/lib/load-state";
import { useMemo } from "react";

export const queryKeys = {
  plants: ["plants"] as const,
  species: ["species"] as const,
  careTasks: ["care_tasks"] as const,
  careTasksForPlant: (plantId: string) => ["care_tasks", plantId] as const,
  harvests: ["harvests"] as const,
  harvestsForPlant: (plantId: string) => ["harvests", plantId] as const,
  weather: ["weather"] as const,
  notifications: ["notifications"] as const,
  diagnosesForPlant: (plantId: string) => ["plant_diagnoses", plantId] as const,
};

export function useSpeciesQuery() {
  return useQuery({
    queryKey: queryKeys.species,
    queryFn: fetchAllSpecies,
    staleTime: 1000 * 60 * 30,
  });
}

export function usePlantsQuery() {
  return useQuery({ queryKey: queryKeys.plants, queryFn: fetchPlants });
}

/** Plants merged with their species defaults — what the rule engine and UI consume. */
export function usePlantsWithSpecies(): { data: PlantWithSpecies[]; load: LoadState } {
  const plantsQuery = usePlantsQuery();
  const speciesQuery = useSpeciesQuery();

  const data = useMemo(() => {
    if (!plantsQuery.data) return [];
    const speciesById = new Map((speciesQuery.data ?? []).map((s) => [s.id, s]));
    return plantsQuery.data.map((plant) =>
      toPlantWithSpecies(
        plant,
        plant.speciesId ? (speciesById.get(plant.speciesId) ?? null) : null,
      ),
    );
  }, [plantsQuery.data, speciesQuery.data]);

  // Species count as required: without them every plant would look like it needs no care.
  return { data, load: combineLoads(plantsQuery, speciesQuery) };
}

export function useIsRefreshingPlants(): boolean {
  return usePlantsQuery().isFetching;
}

/** A plant that was just added is missing from the cached list until the list is refreshed. */
export function waitForPlant(load: LoadState, found: boolean, isRefreshing: boolean): LoadState {
  return { ...load, isLoading: load.isLoading || (!load.isFailed && !found && isRefreshing) };
}

export function usePlantWithSpecies(plantId: string | undefined) {
  const { data, load } = usePlantsWithSpecies();
  const isRefreshing = useIsRefreshingPlants();
  const plant = useMemo(() => data.find((p) => p.id === plantId) ?? null, [data, plantId]);
  return { plant, load: waitForPlant(load, !!plant, isRefreshing) };
}

export function useAllCareTasksQuery() {
  return useQuery({ queryKey: queryKeys.careTasks, queryFn: fetchAllCareTasks });
}

export function useCareTasksForPlantQuery(plantId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.careTasksForPlant(plantId ?? ""),
    queryFn: () => fetchCareTasksForPlant(plantId!),
    enabled: !!plantId,
  });
}

export function useAllHarvestsQuery() {
  return useQuery({ queryKey: queryKeys.harvests, queryFn: fetchAllHarvests });
}

export function useHarvestsForPlantQuery(plantId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.harvestsForPlant(plantId ?? ""),
    queryFn: () => fetchHarvestsForPlant(plantId!),
    enabled: !!plantId,
  });
}

export function useWeatherQuery() {
  return useQuery({ queryKey: queryKeys.weather, queryFn: fetchLatestWeatherByLocation });
}

export function useNotificationsQuery() {
  return useQuery({ queryKey: queryKeys.notifications, queryFn: fetchNotifications });
}

export function usePlantDiagnosesQuery(plantId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.diagnosesForPlant(plantId ?? ""),
    queryFn: () => fetchPlantDiagnoses(plantId!),
    enabled: !!plantId,
  });
}
