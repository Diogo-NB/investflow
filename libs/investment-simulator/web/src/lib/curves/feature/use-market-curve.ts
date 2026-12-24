import { useQuery } from '@tanstack/react-query';
import type { EconomicIndex } from '../../offers/models/offer-terms';
import { useApiFetch } from '../../routes/investment-simulator-deps';
import { curveDetailQuery, curveListQuery } from '../api/curve-api';
import type { CurveDetail } from '../models/curve.types';

export type MarketCurveState =
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly retrying: boolean }
  | { readonly status: 'ready'; readonly curve: CurveDetail };

/** The id of the curve with an index's published values; its page is the index's. */
export function useMarketCurveId(
  index: EconomicIndex | undefined,
): string | undefined {
  const fetchFn = useApiFetch();
  const list = useQuery({
    ...curveListQuery(fetchFn, { index }),
    enabled: index !== undefined,
  });
  return list.data?.find((curve) => curve.followsMarket)?.id;
}

/** An index's published values and what the market expects after them. */
export function useMarketCurve(index: EconomicIndex | undefined) {
  const fetchFn = useApiFetch();
  const list = useQuery({
    ...curveListQuery(fetchFn, { index }),
    enabled: index !== undefined,
  });
  const id = useMarketCurveId(index);
  const detail = useQuery({
    ...curveDetailQuery(fetchFn, id ?? ''),
    enabled: id !== undefined,
  });
  const failed =
    list.isError || detail.isError || (list.isSuccess && id === undefined);
  const state: MarketCurveState = detail.data
    ? { status: 'ready', curve: detail.data }
    : failed
      ? { status: 'error', retrying: list.isFetching || detail.isFetching }
      : { status: 'loading' };
  return {
    state,
    retry: () => void (id === undefined ? list : detail).refetch(),
  };
}
