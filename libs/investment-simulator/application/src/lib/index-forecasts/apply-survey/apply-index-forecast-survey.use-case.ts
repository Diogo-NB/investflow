import { Injectable } from '@nestjs/common';
import { Clock, CommandHandler } from '@investflow/shared-application';
import { AppError, Result } from '@investflow/shared-domain';
import { CurveRepository } from '../../curves/curve.repository';
import { PUBLISHED_CURVE_NAMES } from '../../curves/shared/published-curve-names';
import { IndexForecastRepository } from '../index-forecast.repository';
import { ApplyIndexForecastSurveyCommand } from './apply-index-forecast-survey.command';

@Injectable()
export class ApplyIndexForecastSurveyUseCase
  implements CommandHandler<ApplyIndexForecastSurveyCommand, void>
{
  constructor(
    private readonly forecasts: IndexForecastRepository,
    private readonly curves: CurveRepository,
    private readonly clock: Clock,
  ) {}

  async execute(
    command: ApplyIndexForecastSurveyCommand,
  ): Promise<Result<void, AppError>> {
    const found = await this.forecasts.findMarketForecast(command.index);
    if (found.isErr()) return found;
    const published = await this.curves.findSystemCurve(
      command.index,
      PUBLISHED_CURVE_NAMES[command.index],
    );
    if (published.isErr()) return published;

    const applied = found.value.applySurvey({
      surveyDate: command.surveyDate,
      medians: command.medians,
      publishedThrough: published.value.lastInterval.range.end,
      occurredAt: this.clock.now(),
    });
    if (applied.isErr()) return applied;
    return this.forecasts.save(applied.value);
  }
}
