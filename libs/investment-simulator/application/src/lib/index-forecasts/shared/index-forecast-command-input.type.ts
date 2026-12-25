import { EEconomicIndex } from '@investflow/investment-simulator-domain';

export interface ForecastStepCommandInput {
  readonly startDate: string;
  readonly value: string;
}

export interface CreateIndexForecastCommandInput {
  readonly index: EEconomicIndex;
  readonly name: string;
  readonly steps: readonly ForecastStepCommandInput[];
}

export interface EditIndexForecastCommandInput {
  readonly revision: number;
  readonly name?: string;
  readonly steps?: readonly ForecastStepCommandInput[];
}

export interface IndexForecastIdCommandInput {
  readonly forecastId: string;
}
