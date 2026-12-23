import {
  ForecastIndex,
  IndexForecastSurveyProps,
} from '@investflow/market-data-domain';
import { Result } from '@investflow/shared-domain';
import { IndexForecastSurveyFetchError } from './index-forecast-survey.error';

// The forecasts the market surveys make available.
export abstract class IndexForecastSurveyReader {
  abstract fetchLatest(
    index: ForecastIndex,
  ): Promise<Result<IndexForecastSurveyProps, IndexForecastSurveyFetchError>>;
}
