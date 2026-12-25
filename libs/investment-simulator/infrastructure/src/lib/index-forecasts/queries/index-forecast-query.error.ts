import { AppError, EAppErrorCode } from '@investflow/shared-domain';

export class IndexForecastQueryError extends AppError {
  constructor(cause: unknown) {
    super('Não foi possível carregar as previsões.', {
      code: EAppErrorCode.INDEX_FORECAST_QUERY_FAILED,
      kind: 'infrastructure',
      cause,
    });
  }
}
