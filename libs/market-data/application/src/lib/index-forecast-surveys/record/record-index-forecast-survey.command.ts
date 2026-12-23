import { IndexForecastSurveyProps } from '@investflow/market-data-domain';

export class RecordIndexForecastSurveyCommand {
  private constructor(readonly survey: IndexForecastSurveyProps) {}

  static of(
    survey: IndexForecastSurveyProps,
  ): RecordIndexForecastSurveyCommand {
    return new RecordIndexForecastSurveyCommand(survey);
  }
}
