import { queryOptions } from '@tanstack/react-query';
import { jsonBody, requestJson, type FetchFn } from '../../http/request-json';
import type { EconomicIndex } from '../../offers/models/offer-terms';
import type {
  UserIndexForecastDetail,
  UserIndexForecastEdit,
  UserIndexForecastInput,
  UserIndexForecastSummary,
} from '../models/user-index-forecast.types';

const BASE = '/api/investment-simulator/user-index-forecasts';

export const userIndexForecastKeys = {
  all: ['user-index-forecasts'] as const,
  lists: () => [...userIndexForecastKeys.all, 'list'] as const,
  list: (index: EconomicIndex) =>
    [...userIndexForecastKeys.lists(), index] as const,
  detail: (id: string) => [...userIndexForecastKeys.all, 'detail', id] as const,
};

export function userIndexForecastListQuery(
  fetchFn: FetchFn,
  index: EconomicIndex,
) {
  return queryOptions({
    queryKey: userIndexForecastKeys.list(index),
    queryFn: ({ signal }) =>
      requestJson<UserIndexForecastSummary[]>(
        fetchFn,
        `${BASE}?index=${index}`,
        { signal },
      ),
  });
}

export function userIndexForecastDetailQuery(fetchFn: FetchFn, id: string) {
  return queryOptions({
    queryKey: userIndexForecastKeys.detail(id),
    queryFn: ({ signal }) =>
      requestJson<UserIndexForecastDetail>(fetchFn, `${BASE}/${id}`, {
        signal,
      }),
  });
}

export function createUserIndexForecast(
  fetchFn: FetchFn,
  input: UserIndexForecastInput,
) {
  return requestJson<{ userForecastId: string }>(fetchFn, BASE, {
    method: 'POST',
    ...jsonBody(input),
  });
}

export function editUserIndexForecast(
  fetchFn: FetchFn,
  id: string,
  edit: UserIndexForecastEdit,
) {
  return requestJson<void>(fetchFn, `${BASE}/${id}`, {
    method: 'PATCH',
    ...jsonBody(edit),
  });
}

export function deleteUserIndexForecast(fetchFn: FetchFn, id: string) {
  return requestJson<void>(fetchFn, `${BASE}/${id}`, { method: 'DELETE' });
}
