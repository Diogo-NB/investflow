import {
  CalendarDate,
  CalendarDateRange,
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

export class ForecastMedianPeriodInvalidError extends DomainError {
  constructor(
    index: ForecastIndex,
    surveyDate: CalendarDate,
    { start, end }: CalendarDateRange,
  ) {
    super(
      `A pesquisa de ${surveyDate.toPtBrString()} tem uma previsão de ${index} para um período inválido: de ${start.toPtBrString()} a ${end.toPtBrString()}.`,
      {
        code: EAppErrorCode.INDEX_FORECAST_MEDIAN_PERIOD_INVALID,
        metadata: {
          index,
          surveyDate: surveyDate.toIsoString(),
          startDate: start.toIsoString(),
          endDate: end.toIsoString(),
        },
      },
    );
  }
}
