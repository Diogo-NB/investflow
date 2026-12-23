import {
  ForecastIndex,
  IndexForecastSurvey,
} from '@investflow/market-data-domain';
import { AppError, Repository, Result } from '@investflow/shared-domain';

export abstract class IndexForecastSurveyRepository extends Repository<IndexForecastSurvey> {
  // Reports an index without surveys as IndexForecastSurveyNotFoundError.
  abstract findLatest(
    index: ForecastIndex,
  ): Promise<Result<IndexForecastSurvey, AppError>>;
}
