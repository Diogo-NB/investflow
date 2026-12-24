export const INDEX_FORECAST_SURVEY_IMPORTED = 'IndexForecastSurveyImported';

export interface IndexForecastSurveyImportedContract {
  readonly eventId: string;
  readonly eventType: typeof INDEX_FORECAST_SURVEY_IMPORTED;
  readonly version: number;
  readonly context: 'market-data';
  readonly aggregateType: 'IndexForecastSurvey';
  readonly aggregateId: string;
  readonly occurredAt: string;
  readonly index: 'IPCA' | 'SELIC_TARGET';
  readonly surveyDate: string;
  // Values are fractions as decimal strings: 5.2% is 0.052. For the IPCA, each
  // is the change over a whole month or a whole year, which may overlap. For
  // the SELIC_TARGET, each is the annual rate in force over its period, which
  // starts on the first business day after a Copom decision and ends when the
  // next one takes effect or the year ends. Meetings the survey does not ask
  // about are missing between two periods.
  readonly medians: readonly {
    readonly startDate: string;
    readonly endDate: string;
    readonly value: string;
  }[];
}
