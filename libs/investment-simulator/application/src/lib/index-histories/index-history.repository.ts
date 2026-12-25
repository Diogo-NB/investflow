import {
  IndexHistory,
  EEconomicIndex,
} from '@investflow/investment-simulator-domain';
import { AppError, Repository, Result } from '@investflow/shared-domain';

// Every index has one, so a missing one is a failure, not a not-found.
export abstract class IndexHistoryRepository extends Repository<IndexHistory> {
  abstract findByIndex(
    index: EEconomicIndex,
  ): Promise<Result<IndexHistory, AppError>>;
}
