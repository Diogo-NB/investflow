import { queryOptions } from '@tanstack/react-query';
import { requestJson, type FetchFn } from '../../http/request-json';

export type PublishedIndex =
  | 'CDI'
  | 'SELIC'
  | 'SELIC_TARGET'
  | 'USD_PTAX_SELL'
  | 'IPCA';

export interface PublishedIndexValueChange {
  // A fraction: 0.0025 is 0.25 percentage points, or 0.25%.
  readonly value: string;
  readonly unit:
    | 'FRACTION_PER_YEAR'
    | 'FRACTION_PER_MONTH'
    | 'FRACTION_OF_PREVIOUS_VALUE';
  readonly previousReferenceDate: string;
}

export interface LatestPublishedIndexValue {
  readonly index: PublishedIndex;
  // A monthly value is dated the first day of its month.
  readonly referenceDate: string;
  readonly value: string;
  // A rate is a fraction: 13.65% is 0.1365. One per month can be negative.
  readonly unit: 'FRACTION_PER_YEAR' | 'FRACTION_PER_MONTH' | 'BRL_PER_USD';
  // Null while the index has a single value.
  readonly changeFromPrevious: PublishedIndexValueChange | null;
}

interface LatestPublishedIndexValues {
  // An index with nothing stored yet is absent.
  readonly items: readonly LatestPublishedIndexValue[];
}

export const publishedIndexValueKeys = {
  latest: () => ['published-index-values', 'latest'] as const,
};

// Values arrive at most a few times a day, and the screens show each one's date.
const STALE_TIME_MS = 15 * 60 * 1000;

export function latestPublishedIndexValuesQuery(fetchFn: FetchFn) {
  return queryOptions({
    queryKey: publishedIndexValueKeys.latest(),
    queryFn: ({ signal }) =>
      requestJson<LatestPublishedIndexValues>(
        fetchFn,
        '/api/market-data/published-index-values/latest',
        { signal },
      ),
    select: ({ items }) => items,
    staleTime: STALE_TIME_MS,
  });
}
