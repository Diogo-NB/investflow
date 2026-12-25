import {
  EEconomicIndex,
  ExpectedIndexSteps,
} from '@investflow/investment-simulator-domain';
import { AppError, Result } from '@investflow/shared-domain';

export interface IndexForecastInUse extends ExpectedIndexSteps {
  readonly id: string;
}

// The forecasts that a live simulation refers to, the market's and the users'.
export abstract class IndexForecastsInUseReader {
  abstract findByIndex(
    index: EEconomicIndex,
  ): Promise<Result<readonly IndexForecastInUse[], AppError>>;
}
