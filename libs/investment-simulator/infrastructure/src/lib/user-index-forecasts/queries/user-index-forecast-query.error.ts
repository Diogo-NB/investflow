import { AppError, EAppErrorCode } from '@investflow/shared-domain';

export class UserIndexForecastQueryError extends AppError {
  constructor(cause: unknown) {
    super('Não foi possível carregar as previsões.', {
      code: EAppErrorCode.USER_INDEX_FORECAST_QUERY_FAILED,
      kind: 'infrastructure',
      cause,
    });
  }
}
