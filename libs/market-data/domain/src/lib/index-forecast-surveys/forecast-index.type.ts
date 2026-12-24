import { EPublishedIndex } from '../published-index-series/published-index.enum';

// The indexes whose market forecasts are imported.
export const FORECAST_INDEXES = [
  EPublishedIndex.IPCA,
  EPublishedIndex.SELIC_TARGET,
] as const;

export type ForecastIndex = (typeof FORECAST_INDEXES)[number];
