import { useQuery } from '@tanstack/react-query';
import type { EconomicIndex } from '../../offers/models/offer-terms';
import { useApiFetch } from '../../routes/investment-simulator-deps';
import {
  indexForecastDetailQuery,
  indexForecastListQuery,
} from '../api/index-forecast-api';
import type { IndexForecastDetail } from '../models/index-forecast.types';

export type MarketForecastState =
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly retrying: boolean }
  | { readonly status: 'ready'; readonly forecast: IndexForecastDetail };

/** What the market expects of an index, with the published values before it. */
export function useMarketForecast(index: EconomicIndex | null) {
  const fetchFn = useApiFetch();
  const list = useQuery({
    ...indexForecastListQuery(fetchFn, index ?? 'CDI'),
    enabled: index !== null,
  });
  const id = list.data?.find(({ origin }) => origin === 'SYSTEM')?.id;
  const detail = useQuery({
    ...indexForecastDetailQuery(fetchFn, id ?? ''),
    enabled: id !== undefined,
  });
  const failed =
    list.isError || detail.isError || (list.isSuccess && id === undefined);
  const state: MarketForecastState = detail.data
    ? { status: 'ready', forecast: detail.data }
    : failed
      ? { status: 'error', retrying: list.isFetching || detail.isFetching }
      : { status: 'loading' };
  return {
    state,
    retry: () => void (id === undefined ? list : detail).refetch(),
  };
}
