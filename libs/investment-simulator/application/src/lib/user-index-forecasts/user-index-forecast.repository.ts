import { UserIndexForecast } from '@investflow/investment-simulator-domain';
import { AppError, Repository, Result } from '@investflow/shared-domain';

// A deleted forecast is reported as missing. findById is for the calculation
// worker, which acts for no user.
export abstract class UserIndexForecastRepository extends Repository<UserIndexForecast> {
  // Another owner's forecast is reported as missing too.
  abstract findOwned(
    id: string,
    ownerId: string,
  ): Promise<Result<UserIndexForecast, AppError>>;
}
