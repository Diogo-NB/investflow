import { useQuery } from '@tanstack/react-query';
import type { EconomicIndex } from '../../offers/models/offer-terms';
import { useApiFetch } from '../../routes/investment-simulator-deps';
import { curveListQuery } from '../api/curve-api';

/** The id of the curve with an index's published values; its page is the index's. */
export function useMarketCurveId(
  index: EconomicIndex | undefined,
): string | undefined {
  const fetchFn = useApiFetch();
  const list = useQuery({
    ...curveListQuery(fetchFn, { index }),
    enabled: index !== undefined,
  });
  return list.data?.find((curve) => curve.marketForecast)?.id;
}
