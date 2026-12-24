import { Injectable } from '@nestjs/common';
import {
  FetchNewIndexForecastSurveyCommand,
  FetchNewIndexForecastSurveyUseCase,
  RecordIndexForecastSurveyCommand,
  RecordIndexForecastSurveyUseCase,
} from '@investflow/market-data-application';
import { ForecastIndex } from '@investflow/market-data-domain';
import { CalendarDate } from '@investflow/shared-domain';
import { UnitOfWork } from '@investflow/shared-infrastructure';

@Injectable()
export class IndexForecastSurveyImportJob {
  constructor(
    private readonly fetchNewSurvey: FetchNewIndexForecastSurveyUseCase,
    private readonly recordSurvey: RecordIndexForecastSurveyUseCase,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  // Returns the date of the survey stored, or null when it already was. The
  // fetch stays outside the transaction.
  async importLatest(index: ForecastIndex): Promise<CalendarDate | null> {
    const survey = await this.fetchNewSurvey.execute(
      FetchNewIndexForecastSurveyCommand.of(index),
    );
    if (survey.isErr()) throw survey.error;
    const latest = survey.value;
    if (!latest) return null;

    await this.unitOfWork.run(async () => {
      const recorded = await this.recordSurvey.execute(
        RecordIndexForecastSurveyCommand.of(latest),
      );
      if (recorded.isErr()) throw recorded.error;
    });
    return latest.surveyDate;
  }
}
