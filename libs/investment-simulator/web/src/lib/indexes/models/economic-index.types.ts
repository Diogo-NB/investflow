import type { IndexValueInterval } from '../../index-values/models/index-value.types';
import type { ForecastSurvey } from '../../index-forecasts/models/index-forecast.types';
import type { EconomicIndex } from '../../offers/models/offer-terms';

interface PublishedIndex {
  readonly index: EconomicIndex;
  // The first and last dates with a published value; none is missing between.
  readonly coverage: { readonly startDate: string; readonly endDate: string };
  readonly marketForecast: {
    readonly id: string;
    // Null before the first survey.
    readonly survey: ForecastSurvey | null;
  };
}

export interface EconomicIndexSummary extends PublishedIndex {
  // Decimal fraction in the index's convention.
  readonly lastValue: string;
}

export interface EconomicIndexDetail extends PublishedIndex {
  // Ordered by start date.
  readonly intervals: readonly IndexValueInterval[];
}
