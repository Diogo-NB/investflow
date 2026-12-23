import { ForecastIndex } from '@investflow/market-data-domain';

export class FetchNewIndexForecastSurveyCommand {
  private constructor(readonly index: ForecastIndex) {}

  static of(index: ForecastIndex): FetchNewIndexForecastSurveyCommand {
    return new FetchNewIndexForecastSurveyCommand(index);
  }
}
