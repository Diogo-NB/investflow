import { Curve, EEconomicIndex } from '@investflow/investment-simulator-domain';
import { AppError, Repository, Result } from '@investflow/shared-domain';

// Every index has one, so a missing one is a failure, not a not-found.
export abstract class CurveRepository extends Repository<Curve> {
  abstract findByIndex(index: EEconomicIndex): Promise<Result<Curve, AppError>>;
}
