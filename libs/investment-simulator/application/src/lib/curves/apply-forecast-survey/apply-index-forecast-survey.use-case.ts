import { Injectable } from '@nestjs/common';
import { Clock, CommandHandler } from '@investflow/shared-application';
import { AppError, Result } from '@investflow/shared-domain';
import { CurveRepository } from '../curve.repository';
import { PUBLISHED_CURVE_NAMES } from '../shared/published-curve-names';
import { ApplyIndexForecastSurveyCommand } from './apply-index-forecast-survey.command';

@Injectable()
export class ApplyIndexForecastSurveyUseCase
  implements CommandHandler<ApplyIndexForecastSurveyCommand, void>
{
  constructor(
    private readonly curveRepository: CurveRepository,
    private readonly clock: Clock,
  ) {}

  async execute(
    command: ApplyIndexForecastSurveyCommand,
  ): Promise<Result<void, AppError>> {
    const found = await this.curveRepository.findSystemCurve(
      command.index,
      PUBLISHED_CURVE_NAMES[command.index],
    );
    if (found.isErr()) return found;

    const applied = found.value.applyForecastSurvey(
      command.surveyDate,
      command.medians,
      this.clock.now(),
    );
    if (applied.isErr()) return applied;
    return this.curveRepository.save(found.value);
  }
}
