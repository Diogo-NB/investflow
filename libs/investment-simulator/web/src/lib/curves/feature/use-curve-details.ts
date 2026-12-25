import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { ApiError } from '../../http/api-error';
import { indexForecastDetailQuery } from '../../index-forecasts/api/index-forecast-api';
import type { IndexForecastDetail } from '../../index-forecasts/models/index-forecast.types';
import { useApiFetch } from '../../routes/investment-simulator-deps';
import { simulationKeys } from '../../simulations/api/simulation-api';
import { useLinkedSimulations } from '../../simulations/feature/use-linked-simulations';
import {
  curveDetailQuery,
  curveKeys,
  deleteCurve,
  duplicateCurve,
} from '../api/curve-api';
import type { CurveDetail } from '../models/curve.types';
import { curveListSearch } from '../utils/curve-list-search';

export type CurveDetailsState =
  | { readonly status: 'loading' }
  | { readonly status: 'missing' }
  | { readonly status: 'error'; readonly retrying: boolean }
  | {
      readonly status: 'ready';
      readonly curve: CurveDetail;
      // What the market expects after an index's published values; null for the
      // other curves.
      readonly marketForecast: IndexForecastDetail | null;
    };

export function useCurveDetails(curveId: string) {
  const fetchFn = useApiFetch();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const listSearch = curveListSearch(searchParams);
  const query = useQuery(curveDetailQuery(fetchFn, curveId));
  const forecastId = query.data?.marketForecast?.id;
  const forecast = useQuery({
    ...indexForecastDetailQuery(fetchFn, forecastId ?? ''),
    enabled: forecastId !== undefined,
  });
  // Those on an index's published values are on the market's forecast.
  const link = forecastId ? { forecastId } : { curveId };
  const simulations = useLinkedSimulations(query.data ? link : {});

  const duplicate = useMutation({
    retry: 0,
    mutationFn: () => duplicateCurve(fetchFn, curveId),
    onSuccess: async ({ curveId: copyId }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: curveKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: simulationKeys.options() }),
      ]);
      navigate(`/curvas/${copyId}${listSearch}`);
    },
  });

  const remove = useMutation({
    retry: 0,
    mutationFn: () => deleteCurve(fetchFn, curveId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: curveKeys.lists() }),
        // Its simulations now show it as deleted.
        queryClient.invalidateQueries({ queryKey: simulationKeys.all }),
      ]);
      // Dropped only once the list has replaced this page: while a lazy
      // route loads, the page is still mounted and would refetch it.
      await navigate(`/curvas${listSearch}`);
      queryClient.removeQueries({ queryKey: curveKeys.detail(curveId) });
    },
  });

  // Rendered pending state lags a double click; this guard does not, so one
  // click creates one copy.
  const duplicating = useRef(false);

  const state = ((): CurveDetailsState => {
    if (query.data && (forecast.data || forecastId === undefined)) {
      return {
        status: 'ready',
        curve: query.data,
        marketForecast: forecast.data ?? null,
      };
    }
    if (query.error instanceof ApiError && query.error.status === 404) {
      return { status: 'missing' };
    }
    return query.isError || forecast.isError
      ? { status: 'error', retrying: query.isFetching || forecast.isFetching }
      : { status: 'loading' };
  })();

  return {
    state,
    listSearch,
    retry: () => void (query.data ? forecast : query).refetch(),
    simulations,
    simulationsSearch: forecastId
      ? `forecastId=${forecastId}`
      : `curveId=${curveId}`,
    duplicate: {
      run: () => {
        if (duplicating.current) return;
        duplicating.current = true;
        duplicate.mutate(undefined, {
          onSettled: () => {
            duplicating.current = false;
          },
        });
      },
      pending: duplicate.isPending,
      failed: duplicate.isError,
    },
    remove: {
      run: () => {
        if (!remove.isPending) remove.mutate();
      },
      pending: remove.isPending,
      failed: remove.isError,
    },
  };
}
