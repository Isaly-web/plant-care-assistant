/** The parts of a TanStack Query result needed to tell "nothing there" from "could not load". */
export interface LoadableQuery {
  data: unknown;
  isError: boolean;
  fetchStatus: "fetching" | "paused" | "idle";
  refetch: () => unknown;
}

export interface LoadState {
  isLoading: boolean;
  /** Something the page needs has never loaded, so an empty list must not be shown as a fact. */
  isFailed: boolean;
  /** Fetches the failed parts again. */
  retry: () => void;
}

// Data from an earlier fetch is still worth showing when a later refresh fails. A query that is
// "paused" is waiting for the network: it reports no error, but there is nothing to show either.
function hasFailed(query: LoadableQuery): boolean {
  return query.data === undefined && (query.isError || query.fetchStatus === "paused");
}

export function combineLoads(...queries: LoadableQuery[]): LoadState {
  const isFailed = queries.some(hasFailed);
  return {
    isFailed,
    isLoading: !isFailed && queries.some((q) => q.data === undefined),
    retry: () => queries.filter(hasFailed).forEach((q) => void q.refetch()),
  };
}

export function mergeLoads(...loads: LoadState[]): LoadState {
  const isFailed = loads.some((l) => l.isFailed);
  return {
    isFailed,
    isLoading: !isFailed && loads.some((l) => l.isLoading),
    retry: () => loads.forEach((l) => l.retry()),
  };
}
