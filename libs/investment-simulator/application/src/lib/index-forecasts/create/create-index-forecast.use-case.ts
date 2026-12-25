import { Injectable } from '@nestjs/common';
import { IndexForecast } from '@investflow/investment-simulator-domain';
import { CommandHandler } from '@investflow/shared-application';
import { AppError, Result } from '@investflow/shared-domain';
import { IndexHistoryRepository } from '../../index-histories/index-history.repository';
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
    private readonly histories: IndexHistoryRepository,
  ) {}

  async execute(
    command: CreateIndexForecastCommand,
  ): Promise<Result<CreateIndexForecastOutput, AppError>> {
    const { ownerId, index, name, steps } = command;
    const published = await this.histories.findByIndex(index);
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
