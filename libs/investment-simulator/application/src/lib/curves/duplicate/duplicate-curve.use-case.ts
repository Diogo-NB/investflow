import { Injectable } from '@nestjs/common';
import {
  Curve,
  CurveInterval,
  IndexValuesUsedBuilder,
} from '@investflow/investment-simulator-domain';
import { Clock, CommandHandler } from '@investflow/shared-application';
import { AppError, Result } from '@investflow/shared-domain';
import { CurveNotFoundError } from '../curve-not-found.error';
import { IndexForecastRepository } from '../../index-forecasts/index-forecast.repository';
import { CurveRepository } from '../curve.repository';
import { PUBLISHED_CURVE_NAMES } from '../shared/published-curve-names';
import { DuplicateCurveCommand } from './duplicate-curve.command';

export interface DuplicateCurveOutput {
  readonly curveId: string;
}

@Injectable()
export class DuplicateCurveUseCase
  implements CommandHandler<DuplicateCurveCommand, DuplicateCurveOutput>
{
  constructor(
    private readonly curveRepository: CurveRepository,
    private readonly forecastRepository: IndexForecastRepository,
    private readonly clock: Clock,
  ) {}

  async execute(
    command: DuplicateCurveCommand,
  ): Promise<Result<DuplicateCurveOutput, AppError>> {
    const source = await this.curveRepository.findById(command.curveId);
    if (source.isErr()) return source;
    if (!source.value.isVisibleTo(command.actorId)) {
      return Result.err(new CurveNotFoundError(source.value.id));
    }

    const intervals = await this.intervalsToCopy(source.value);
    if (intervals.isErr()) return intervals;
    const copy = source.value.duplicateFor({
      ownerId: command.actorId,
      intervals: intervals.value,
      occurredAt: this.clock.now(),
    });
    if (copy.isErr()) return copy;
    const saved = await this.curveRepository.save(copy.value);
    return saved.map(() => ({ curveId: copy.value.id }));
  }

  // The published values go on with what the market expects, until the last date
  // it was surveyed for.
  private async intervalsToCopy(
    curve: Curve,
  ): Promise<Result<readonly CurveInterval[], AppError>> {
    const { ownerId, index, name, intervals } = curve;
    if (ownerId !== null || name !== PUBLISHED_CURVE_NAMES[index]) {
      return Result.ok(intervals);
    }
    const forecast = await this.forecastRepository.findMarketForecast(index);
    if (forecast.isErr()) return forecast;
    const valuesUsed = IndexValuesUsedBuilder.build(curve, forecast.value);
    const end = valuesUsed.expectedThrough(
      forecast.value.survey?.endDate ?? null,
    );
    return Result.ok(end ? valuesUsed.intervalsUntil(end) : intervals);
  }
}
