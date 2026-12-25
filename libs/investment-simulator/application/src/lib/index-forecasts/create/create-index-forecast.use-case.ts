import { Injectable } from '@nestjs/common';
import { IndexForecast } from '@investflow/investment-simulator-domain';
import { CommandHandler } from '@investflow/shared-application';
import { AppError, Result } from '@investflow/shared-domain';
import { CurveRepository } from '../../curves/curve.repository';
import { PUBLISHED_CURVE_NAMES } from '../../curves/shared/published-curve-names';
import { IndexForecastRepository } from '../index-forecast.repository';
import { CreateIndexForecastCommand } from './create-index-forecast.command';

export interface CreateIndexForecastOutput {
  readonly forecastId: string;
}

@Injectable()
export class CreateIndexForecastUseCase
  implements
    CommandHandler<CreateIndexForecastCommand, CreateIndexForecastOutput>
{
  constructor(
    private readonly forecasts: IndexForecastRepository,
    private readonly curves: CurveRepository,
  ) {}

  async execute(
    command: CreateIndexForecastCommand,
  ): Promise<Result<CreateIndexForecastOutput, AppError>> {
    const { ownerId, index, name, steps } = command;
    const published = await this.curves.findSystemCurve(
      index,
      PUBLISHED_CURVE_NAMES[index],
    );
    if (published.isErr()) return published;

    const forecast = IndexForecast.create({
      ownerId,
      index,
      name,
      steps,
      publishedThrough: published.value.lastInterval.range.end,
    });
    if (forecast.isErr()) return forecast;

    const saved = await this.forecasts.save(forecast.value);
    return saved.map(() => ({ forecastId: forecast.value.id }));
  }
}
