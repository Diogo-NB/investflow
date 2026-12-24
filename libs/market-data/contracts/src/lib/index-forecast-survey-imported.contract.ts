export const INDEX_FORECAST_SURVEY_IMPORTED = 'IndexForecastSurveyImported';

export interface IndexForecastSurveyImportedContract {
  readonly eventId: string;
  readonly eventType: typeof INDEX_FORECAST_SURVEY_IMPORTED;
  readonly version: number;
  readonly context: 'market-data';
  readonly aggregateType: 'IndexForecastSurvey';
  readonly aggregateId: string;
  readonly occurredAt: string;
  readonly index: 'IPCA';
  readonly surveyDate: string;
  // Each covers a whole month or a whole year, which may overlap. A value is
  // the change over its period as a decimal string: 5.2% is 0.052.
  readonly medians: readonly {
    readonly startDate: string;
    readonly endDate: string;
    readonly value: string;
  }[];
}
