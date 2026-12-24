import { useQuery } from '@tanstack/react-query';
import { useApiFetch } from '../../routes/investment-simulator-deps';
import { simulationListQuery } from '../api/simulation-api';
import type { SimulationListItem } from '../models/simulation.types';
import type { SimulationListFilters } from '../utils/simulation-list-search';

// total also says how many simulations a change or deletion affects.
export type LinkedSimulationsState =
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly retrying: boolean }
  | {
      readonly status: 'ready';
      readonly items: readonly SimulationListItem[];
      readonly total: number;
    };

/**
 * The first page of the user's simulations on one curve or forecast; nothing
 * is read while its id is undefined.
 */
export function useLinkedSimulations(
  link: Pick<SimulationListFilters, 'curveId' | 'userForecastId'>,
) {
  const fetchFn = useApiFetch();
  const query = useQuery({
    ...simulationListQuery(fetchFn, { ...link, page: 1 }),
    enabled: Object.values(link).some((id) => id !== undefined),
  });
  const state: LinkedSimulationsState = query.data
    ? { status: 'ready', items: query.data.items, total: query.data.total }
    : query.isError
      ? { status: 'error', retrying: query.isFetching }
      : { status: 'loading' };
  return { state, retry: () => void query.refetch() };
}
