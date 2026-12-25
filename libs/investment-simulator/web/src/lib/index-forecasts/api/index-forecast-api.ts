import { queryOptions } from '@tanstack/react-query';
import { jsonBody, requestJson, type FetchFn } from '../../http/request-json';
import type { EconomicIndex } from '../../offers/models/offer-terms';
import type {
  IndexForecastDetail,
  IndexForecastEdit,
  IndexForecastInput,
  IndexForecastSummary,
} from '../models/index-forecast.types';

const BASE = '/api/investment-simulator/index-forecasts';

export const indexForecastKeys = {
  all: ['index-forecasts'] as const,
  lists: () => [...indexForecastKeys.all, 'list'] as const,
  list: (index: EconomicIndex) =>
    [...indexForecastKeys.lists(), index] as const,
  detail: (id: string) => [...indexForecastKeys.all, 'detail', id] as const,
};

export function indexForecastListQuery(fetchFn: FetchFn, index: EconomicIndex) {
  return queryOptions({
    queryKey: indexForecastKeys.list(index),
    queryFn: ({ signal }) =>
      requestJson<IndexForecastSummary[]>(fetchFn, `${BASE}?index=${index}`, {
        signal,
      }),
  });
}

export function indexForecastDetailQuery(fetchFn: FetchFn, id: string) {
  return queryOptions({
    queryKey: indexForecastKeys.detail(id),
    queryFn: ({ signal }) =>
      requestJson<IndexForecastDetail>(fetchFn, `${BASE}/${id}`, {
        signal,
      }),
  });
}

export function createIndexForecast(
  fetchFn: FetchFn,
  input: IndexForecastInput,
) {
  return requestJson<{ forecastId: string }>(fetchFn, BASE, {
    method: 'POST',
    ...jsonBody(input),
  });
}

export function editIndexForecast({
  fetchFn,
  id,
  edit,
}: {
  readonly fetchFn: FetchFn;
  readonly id: string;
  readonly edit: IndexForecastEdit;
}) {
  return requestJson<void>(fetchFn, `${BASE}/${id}`, {
    method: 'PATCH',
    ...jsonBody(edit),
  });
}

export function deleteIndexForecast(fetchFn: FetchFn, id: string) {
  return requestJson<void>(fetchFn, `${BASE}/${id}`, { method: 'DELETE' });
}
