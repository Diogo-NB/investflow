import { EPublishedIndex } from '../published-index-series/published-index.enum';

// The indexes whose market forecasts are imported.
export const FORECAST_INDEXES = [EPublishedIndex.IPCA] as const;

export type ForecastIndex = (typeof FORECAST_INDEXES)[number];
