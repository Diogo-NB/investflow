import {
  CalendarDate,
  DomainError,
  EAppErrorCode,
} from '@investflow/shared-domain';
import { ForecastIndex } from './forecast-index.type';

export class IndexForecastSurveyEmptyError extends DomainError {
  constructor(index: ForecastIndex, surveyDate: CalendarDate) {
    super(
      `A pesquisa de ${surveyDate.toPtBrString()} não tem previsões de ${index}.`,
      {
        code: EAppErrorCode.INDEX_FORECAST_SURVEY_EMPTY,
        metadata: { index, surveyDate: surveyDate.toIsoString() },
      },
    );
  }
}
