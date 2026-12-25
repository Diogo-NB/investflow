import { Injectable } from '@nestjs/common';
import {
  IndexForecast,
  IndexValuesUsed,
  IndexValuesUsedBuilder,
} from '@investflow/investment-simulator-domain';
import { QueryHandler } from '@investflow/shared-application';
import { AppError, Result } from '@investflow/shared-domain';
import { CurveRepository } from '../../curves/curve.repository';
import { PUBLISHED_CURVE_NAMES } from '../../curves/shared/published-curve-names';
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
    private readonly curveRepository: CurveRepository,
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

    const curve = await this.curveRepository.findSystemCurve(
      forecast.index,
      PUBLISHED_CURVE_NAMES[forecast.index],
    );
    if (curve.isErr()) return curve;
    return Result.ok({
      forecast,
      valuesUsed: IndexValuesUsedBuilder.build(curve.value, forecast),
    });
  }
}
