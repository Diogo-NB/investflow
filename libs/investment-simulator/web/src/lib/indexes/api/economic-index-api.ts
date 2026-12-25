import { queryOptions } from '@tanstack/react-query';
import { requestJson, type FetchFn } from '../../http/request-json';
import type { EconomicIndex } from '../../offers/models/offer-terms';
import type {
  EconomicIndexDetail,
  EconomicIndexSummary,
} from '../models/economic-index.types';

const BASE = '/api/investment-simulator/indexes';

const economicIndexKeys = {
  all: ['economic-indexes'] as const,
  list: () => [...economicIndexKeys.all, 'list'] as const,
  detail: (index: EconomicIndex) =>
    [...economicIndexKeys.all, 'detail', index] as const,
};

export function economicIndexListQuery(fetchFn: FetchFn) {
  return queryOptions({
    queryKey: economicIndexKeys.list(),
    queryFn: ({ signal }) =>
      requestJson<EconomicIndexSummary[]>(fetchFn, BASE, { signal }),
  });
}

export function economicIndexDetailQuery(
  fetchFn: FetchFn,
  index: EconomicIndex,
) {
  return queryOptions({
    queryKey: economicIndexKeys.detail(index),
    queryFn: ({ signal }) =>
      requestJson<EconomicIndexDetail>(fetchFn, `${BASE}/${index}`, { signal }),
  });
}
