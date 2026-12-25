import { Injectable } from '@nestjs/common';
import { IndexForecast } from '@investflow/investment-simulator-domain';
import { CommandHandler } from '@investflow/shared-application';
import { AppError, Result } from '@investflow/shared-domain';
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
  constructor(private readonly forecasts: IndexForecastRepository) {}

  async execute(
    command: CreateIndexForecastCommand,
  ): Promise<Result<CreateIndexForecastOutput, AppError>> {
    const { ownerId, index, name, steps } = command;
    const forecast = IndexForecast.create({ ownerId, index, name, steps });
    if (forecast.isErr()) return forecast;

    const saved = await this.forecasts.save(forecast.value);
    return saved.map(() => ({ forecastId: forecast.value.id }));
  }
}
