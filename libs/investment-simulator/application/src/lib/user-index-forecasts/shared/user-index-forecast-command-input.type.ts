import { EEconomicIndex } from '@investflow/investment-simulator-domain';

export interface ForecastStepCommandInput {
  readonly startDate: string;
  readonly value: string;
}

export interface CreateUserIndexForecastCommandInput {
  readonly index: EEconomicIndex;
  readonly name: string;
  readonly steps: readonly ForecastStepCommandInput[];
}

export interface EditUserIndexForecastCommandInput {
  readonly revision: number;
  readonly name?: string;
  readonly steps?: readonly ForecastStepCommandInput[];
}

export interface UserIndexForecastIdCommandInput {
  readonly userForecastId: string;
}
