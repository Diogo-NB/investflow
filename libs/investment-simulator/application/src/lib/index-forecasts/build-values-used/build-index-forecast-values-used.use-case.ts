import { Injectable } from '@nestjs/common';
import {
  IndexForecast,
  IndexValuesUsed,
  IndexValuesUsedBuilder,
} from '@investflow/investment-simulator-domain';
import { QueryHandler } from '@investflow/shared-application';
import { AppError, Result } from '@investflow/shared-domain';
import { IndexHistoryRepository } from '../../index-histories/index-history.repository';
import { IndexForecastNotFoundError } from '../index-forecast-not-found.error';
import { IndexForecastRepository } from '../index-forecast.repository';
import { BuildIndexForecastValuesUsedQuery } from './build-index-forecast-values-used.query';

export interface IndexForecastValuesUsed {
  readonly forecast: IndexForecast;
  // What a calculation on the forecast reads now.
  readonly valuesUsed: IndexValuesUsed;
}

@Injectable()
export class BuildIndexForecastValuesUsedUseCase
  implements
    QueryHandler<BuildIndexForecastValuesUsedQuery, IndexForecastValuesUsed>
{
  constructor(
    private readonly forecastRepository: IndexForecastRepository,
    private readonly historyRepository: IndexHistoryRepository,
  ) {}

  async execute({
    viewerId,
    forecastId,
  }: BuildIndexForecastValuesUsedQuery): Promise<
    Result<IndexForecastValuesUsed, AppError>
  > {
    const found = await this.forecastRepository.findById(forecastId);
    if (found.isErr()) return found;
    const forecast = found.value;
    if (!forecast.isVisibleTo(viewerId)) {
      return Result.err(new IndexForecastNotFoundError(forecastId));
    }

    const history = await this.historyRepository.findByIndex(forecast.index);
    if (history.isErr()) return history;
    return Result.ok({
      forecast,
      valuesUsed: IndexValuesUsedBuilder.build(history.value, forecast),
    });
  }
}
