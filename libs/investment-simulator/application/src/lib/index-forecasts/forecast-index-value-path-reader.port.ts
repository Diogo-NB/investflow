import { IndexValuePath } from '@investflow/investment-simulator-domain';
import { AppError, Result } from '@investflow/shared-domain';

// The values a calculation on a forecast reads now.
export abstract class ForecastIndexValuePathReader {
  // Another owner's, a deleted, or an unknown forecast is reported as missing.
  abstract findVisible(
    viewerId: string,
    forecastId: string,
  ): Promise<Result<IndexValuePath, AppError>>;
}
