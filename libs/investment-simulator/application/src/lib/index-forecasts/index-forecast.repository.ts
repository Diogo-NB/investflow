import {
  EEconomicIndex,
  IndexForecast,
} from '@investflow/investment-simulator-domain';
import { AppError, Repository, Result } from '@investflow/shared-domain';

// A deleted forecast is reported as missing.
export abstract class IndexForecastRepository extends Repository<IndexForecast> {
  // Every index has one, from the database's first migration on.
  abstract findMarketForecast(
    index: EEconomicIndex,
  ): Promise<Result<IndexForecast, AppError>>;

  // Those a live simulation refers to, the market's and the users'.
  abstract findInUseByIndex(
    index: EEconomicIndex,
  ): Promise<Result<readonly IndexForecast[], AppError>>;
}
