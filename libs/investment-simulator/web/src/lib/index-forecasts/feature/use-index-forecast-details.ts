import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { useMarketCurveId } from '../../curves/feature/use-market-curve';
import { ApiError } from '../../http/api-error';
import { useApiFetch } from '../../routes/investment-simulator-deps';
import { simulationKeys } from '../../simulations/api/simulation-api';
import { useLinkedSimulations } from '../../simulations/feature/use-linked-simulations';
import {
  deleteIndexForecast,
  indexForecastDetailQuery,
  indexForecastKeys,
} from '../api/index-forecast-api';
import type { IndexForecastDetail } from '../models/index-forecast.types';

export type IndexForecastDetailsState =
  | { readonly status: 'loading' }
  | { readonly status: 'missing' }
  | { readonly status: 'error'; readonly retrying: boolean }
  | { readonly status: 'ready'; readonly forecast: IndexForecastDetail };

export function useIndexForecastDetails(forecastId: string) {
  const fetchFn = useApiFetch();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const query = useQuery(indexForecastDetailQuery(fetchFn, forecastId));
  const simulations = useLinkedSimulations({ forecastId });
  const indexCurveId = useMarketCurveId(query.data?.index);
  const indexPath = indexCurveId && `/curvas/${indexCurveId}`;

  const remove = useMutation({
    retry: 0,
    mutationFn: () => deleteIndexForecast(fetchFn, forecastId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: indexForecastKeys.lists(),
        }),
        queryClient.invalidateQueries({ queryKey: simulationKeys.options() }),
      ]);
      // Dropped only once the next page has replaced this one, which would
      // refetch it while still mounted.
      await navigate(indexPath ?? '/curvas');
      queryClient.removeQueries({
        queryKey: indexForecastKeys.detail(forecastId),
      });
    },
    // It may be in use since this page counted.
    onError: () =>
      queryClient.invalidateQueries({ queryKey: simulationKeys.lists() }),
  });

  const state: IndexForecastDetailsState = query.data
    ? { status: 'ready', forecast: query.data }
    : query.isError
      ? query.error instanceof ApiError && query.error.status === 404
        ? { status: 'missing' }
        : { status: 'error', retrying: query.isFetching }
      : { status: 'loading' };

  return {
    state,
    // The page of its index, once known.
    indexPath,
    retry: () => void query.refetch(),
    simulations,
    remove: {
      run: () => {
        if (!remove.isPending) remove.mutate();
      },
      pending: remove.isPending,
      problem: remove.error
        ? remove.error instanceof ApiError && remove.error.userMessage
          ? remove.error.userMessage
          : 'Não foi possível excluir. Tente novamente.'
        : null,
      reset: remove.reset,
    },
  };
}
