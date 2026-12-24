import { Injectable } from '@nestjs/common';
import { UserIndexForecast } from '@investflow/investment-simulator-domain';
import { CommandHandler } from '@investflow/shared-application';
import { AppError, Result } from '@investflow/shared-domain';
import { UserIndexForecastRepository } from '../user-index-forecast.repository';
import { CreateUserIndexForecastCommand } from './create-user-index-forecast.command';

export interface CreateUserIndexForecastOutput {
  readonly userForecastId: string;
}

@Injectable()
export class CreateUserIndexForecastUseCase
  implements
    CommandHandler<
      CreateUserIndexForecastCommand,
      CreateUserIndexForecastOutput
    >
{
  constructor(private readonly forecasts: UserIndexForecastRepository) {}

  async execute(
    command: CreateUserIndexForecastCommand,
  ): Promise<Result<CreateUserIndexForecastOutput, AppError>> {
    const { ownerId, index, name, steps } = command;
    const forecast = UserIndexForecast.create({ ownerId, index, name, steps });
    if (forecast.isErr()) return forecast;

    const saved = await this.forecasts.save(forecast.value);
    return saved.map(() => ({ userForecastId: forecast.value.id }));
  }
}
