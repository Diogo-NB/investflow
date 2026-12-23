import { Injectable } from '@nestjs/common';
import { IndexForecastSurveyProps } from '@investflow/market-data-domain';
import { CommandHandler } from '@investflow/shared-application';
import { AppError, NotFoundError, Result } from '@investflow/shared-domain';
import { IndexForecastSurveyReader } from '../index-forecast-survey-reader.port';
import { IndexForecastSurveyRepository } from '../index-forecast-survey.repository';
import { FetchNewIndexForecastSurveyCommand } from './fetch-new-index-forecast-survey.command';

@Injectable()
export class FetchNewIndexForecastSurveyUseCase
  implements
    CommandHandler<
      FetchNewIndexForecastSurveyCommand,
      IndexForecastSurveyProps | null
    >
{
  constructor(
    private readonly surveyRepository: IndexForecastSurveyRepository,
    private readonly reader: IndexForecastSurveyReader,
  ) {}

  // Null when the latest survey is already stored.
  async execute({
    index,
  }: FetchNewIndexForecastSurveyCommand): Promise<
    Result<IndexForecastSurveyProps | null, AppError>
  > {
    const fetched = await this.reader.fetchLatest(index);
    if (fetched.isErr()) return fetched;

    const stored = await this.surveyRepository.findLatest(index);
    if (stored.isErr() && !(stored.error instanceof NotFoundError)) {
      return stored;
    }
    const lastSurveyDate = stored.valueOrNull?.surveyDate;
    return Result.ok(
      lastSurveyDate?.isOnOrAfter(fetched.value.surveyDate)
        ? null
        : fetched.value,
    );
  }
}
