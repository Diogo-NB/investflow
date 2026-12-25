import { useQuery } from '@tanstack/react-query';
import { indexForecastDetailQuery } from '../../index-forecasts/api/index-forecast-api';
import type { IndexForecastDetail } from '../../index-forecasts/models/index-forecast.types';
import type { EconomicIndex } from '../../offers/models/offer-terms';
import { useApiFetch } from '../../routes/investment-simulator-deps';
import { useLinkedSimulations } from '../../simulations/feature/use-linked-simulations';
import { economicIndexDetailQuery } from '../api/economic-index-api';
import type { EconomicIndexDetail } from '../models/economic-index.types';

export type IndexDetailsState =
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly retrying: boolean }
  | {
      readonly status: 'ready';
      readonly published: EconomicIndexDetail;
      // What the market expects after them.
      readonly marketForecast: IndexForecastDetail;
    };

export function useIndexDetails(index: EconomicIndex) {
  const fetchFn = useApiFetch();
  const published = useQuery(economicIndexDetailQuery(fetchFn, index));
  const forecastId = published.data?.marketForecast.id;
  const marketForecast = useQuery({
    ...indexForecastDetailQuery(fetchFn, forecastId ?? ''),
    enabled: forecastId !== undefined,
  });
  const state: IndexDetailsState =
    published.data && marketForecast.data
      ? {
          status: 'ready',
          published: published.data,
          marketForecast: marketForecast.data,
        }
      : published.isError || marketForecast.isError
        ? {
            status: 'error',
            retrying: published.isFetching || marketForecast.isFetching,
          }
        : { status: 'loading' };
  return {
    state,
    retry: () => void (published.data ? marketForecast : published).refetch(),
    simulations: useLinkedSimulations(forecastId),
  };
}
