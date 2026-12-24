import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { useMarketCurveId } from '../../curves/feature/use-market-curve';
import { ApiError } from '../../http/api-error';
import { useApiFetch } from '../../routes/investment-simulator-deps';
import { simulationKeys } from '../../simulations/api/simulation-api';
import { useLinkedSimulations } from '../../simulations/feature/use-linked-simulations';
import {
  deleteUserIndexForecast,
  userIndexForecastDetailQuery,
  userIndexForecastKeys,
} from '../api/user-index-forecast-api';
import type { UserIndexForecastDetail } from '../models/user-index-forecast.types';

export type UserIndexForecastDetailsState =
  | { readonly status: 'loading' }
  | { readonly status: 'missing' }
  | { readonly status: 'error'; readonly retrying: boolean }
  | { readonly status: 'ready'; readonly forecast: UserIndexForecastDetail };

export function useUserIndexForecastDetails(userForecastId: string) {
  const fetchFn = useApiFetch();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const query = useQuery(userIndexForecastDetailQuery(fetchFn, userForecastId));
  const simulations = useLinkedSimulations({ userForecastId });
  const indexCurveId = useMarketCurveId(query.data?.index);

  const remove = useMutation({
    retry: 0,
    mutationFn: () => deleteUserIndexForecast(fetchFn, userForecastId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: userIndexForecastKeys.lists(),
        }),
        queryClient.invalidateQueries({ queryKey: simulationKeys.options() }),
      ]);
      // Dropped only once the next page has replaced this one, which would
      // refetch it while still mounted.
      await navigate(indexCurveId ? `/curvas/${indexCurveId}` : '/curvas');
      queryClient.removeQueries({
        queryKey: userIndexForecastKeys.detail(userForecastId),
      });
    },
    // It may be in use since this page counted.
    onError: () =>
      queryClient.invalidateQueries({ queryKey: simulationKeys.lists() }),
  });

  const state: UserIndexForecastDetailsState = query.data
    ? { status: 'ready', forecast: query.data }
    : query.isError
      ? query.error instanceof ApiError && query.error.status === 404
        ? { status: 'missing' }
        : { status: 'error', retrying: query.isFetching }
      : { status: 'loading' };

  return {
    state,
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
