import { EAppErrorCode, NotFoundError } from '@investflow/shared-domain';

export class IndexForecastNotFoundError extends NotFoundError {
  constructor(forecastId: string) {
    super('Esta previsão não está mais disponível.', {
      code: EAppErrorCode.INDEX_FORECAST_NOT_FOUND,
      metadata: { forecastId },
    });
  }
}
