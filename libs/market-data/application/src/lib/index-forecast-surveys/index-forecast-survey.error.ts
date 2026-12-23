import { ForecastIndex } from '@investflow/market-data-domain';
import {
  AppError,
  EAppErrorCode,
  NotFoundError,
} from '@investflow/shared-domain';

export class IndexForecastSurveyNotFoundError extends NotFoundError {
  constructor(metadata: Readonly<Record<string, unknown>>) {
    super('Esta pesquisa de previsões não existe.', {
      code: EAppErrorCode.INDEX_FORECAST_SURVEY_NOT_FOUND,
      metadata,
    });
  }
}

export class IndexForecastSurveyFetchError extends AppError {
  constructor(index: ForecastIndex, cause: unknown) {
    super(`Não foi possível obter as previsões de ${index}.`, {
      code: EAppErrorCode.INDEX_FORECAST_SURVEY_FETCH_FAILED,
      kind: 'external',
      metadata: { index },
      cause,
    });
  }
}
