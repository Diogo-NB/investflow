import { EAppErrorCode, NotFoundError } from '@investflow/shared-domain';

export class UserIndexForecastNotFoundError extends NotFoundError {
  constructor(userForecastId: string) {
    super('Esta previsão não está mais disponível.', {
      code: EAppErrorCode.USER_INDEX_FORECAST_NOT_FOUND,
      metadata: { userForecastId },
    });
  }
}
