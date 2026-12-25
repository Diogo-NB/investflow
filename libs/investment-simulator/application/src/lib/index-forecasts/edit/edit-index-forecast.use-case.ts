import { Injectable } from '@nestjs/common';
import { Clock, CommandHandler } from '@investflow/shared-application';
import { AppError, Result } from '@investflow/shared-domain';
import { CurveRepository } from '../../curves/curve.repository';
import { PUBLISHED_CURVE_NAMES } from '../../curves/shared/published-curve-names';
import { IndexForecastNotFoundError } from '../index-forecast-not-found.error';
import { IndexForecastRepository } from '../index-forecast.repository';
import { EditIndexForecastCommand } from './edit-index-forecast.command';

@Injectable()
export class EditIndexForecastUseCase
  implements CommandHandler<EditIndexForecastCommand, void>
{
  constructor(
    private readonly forecasts: IndexForecastRepository,
    private readonly curves: CurveRepository,
    private readonly clock: Clock,
  ) {}

  async execute(
    command: EditIndexForecastCommand,
  ): Promise<Result<void, AppError>> {
    const found = await this.forecasts.findById(command.forecastId);
    if (found.isErr()) return found;
    const forecast = found.value;
    if (!forecast.isVisibleTo(command.ownerId)) {
      return Result.err(new IndexForecastNotFoundError(forecast.id));
    }
    const current = forecast.assertRevision(command.revision);
    if (current.isErr()) return current;

    const published = await this.curves.findSystemCurve(
      forecast.index,
      PUBLISHED_CURVE_NAMES[forecast.index],
    );
    if (published.isErr()) return published;

    const edited = forecast.edit({
      actorId: command.ownerId,
      name: command.name,
      steps: command.steps,
      publishedThrough: published.value.lastInterval.range.end,
      occurredAt: this.clock.now(),
    });
    if (edited.isErr()) return edited;
    return this.forecasts.save(edited.value);
  }
}
