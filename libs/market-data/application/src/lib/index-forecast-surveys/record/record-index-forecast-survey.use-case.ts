import { Injectable } from '@nestjs/common';
import { IndexForecastSurvey } from '@investflow/market-data-domain';
import { Clock, CommandHandler } from '@investflow/shared-application';
import { AppError, Result } from '@investflow/shared-domain';
import { IndexForecastSurveyRepository } from '../index-forecast-survey.repository';
import { RecordIndexForecastSurveyCommand } from './record-index-forecast-survey.command';

@Injectable()
export class RecordIndexForecastSurveyUseCase
  implements CommandHandler<RecordIndexForecastSurveyCommand, void>
{
  constructor(
    private readonly surveyRepository: IndexForecastSurveyRepository,
    private readonly clock: Clock,
  ) {}

  async execute(
    command: RecordIndexForecastSurveyCommand,
  ): Promise<Result<void, AppError>> {
    const survey = IndexForecastSurvey.create(command.survey, this.clock.now());
    if (survey.isErr()) return survey;
    return this.surveyRepository.save(survey.value);
  }
}
