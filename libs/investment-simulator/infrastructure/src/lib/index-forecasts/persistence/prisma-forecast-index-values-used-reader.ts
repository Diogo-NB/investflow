import {
  ForecastIndexValuesUsedReader,
  IndexForecastNotFoundError,
} from '@investflow/investment-simulator-application';
import {
  EEconomicIndex,
  IndexValuesUsed,
  IndexValuesUsedBuilder,
} from '@investflow/investment-simulator-domain';
import { Result } from '@investflow/shared-domain';
import { PrismaService } from '@investflow/shared-infrastructure';
import { Injectable } from '@nestjs/common';
import { CurveMapper } from '../../curves/persistence/curve.mapper';
import { PrismaCurveRepository } from '../../curves/persistence/prisma-curve.repository';
import { visibleForecastWhere } from '../queries/index-forecast-projection';
import { IndexForecastQueryError } from '../queries/index-forecast-query.error';
import { IndexForecastMapper } from './index-forecast.mapper';

@Injectable()
export class PrismaForecastIndexValuesUsedReader
  implements ForecastIndexValuesUsedReader
{
  constructor(private readonly prisma: PrismaService) {}

  async findVisible(
    viewerId: string,
    forecastId: string,
  ): Promise<
    Result<
      IndexValuesUsed,
      IndexForecastNotFoundError | IndexForecastQueryError
    >
  > {
    const valuesUsed = await Result.fromPromise(
      () => this.read(viewerId, forecastId),
      (cause) => new IndexForecastQueryError(cause),
    );
    if (valuesUsed.isErr()) return valuesUsed;
    return valuesUsed.value
      ? Result.ok(valuesUsed.value)
      : Result.err(new IndexForecastNotFoundError(forecastId));
  }

  private async read(
    viewerId: string,
    id: string,
  ): Promise<IndexValuesUsed | null> {
    const forecast = await this.prisma.client.indexForecast.findFirst({
      where: { id, ...visibleForecastWhere(viewerId) },
      select: {
        index: true,
        steps: {
          select: { startDate: true, value: true },
          orderBy: { startDate: 'asc' },
        },
      },
    });
    if (!forecast) return null;
    const index = forecast.index as EEconomicIndex;
    const { intervals } = await this.prisma.client.curve.findFirstOrThrow({
      where: PrismaCurveRepository.publishedCurvesWhere([forecast.index]),
      select: {
        intervals: {
          select: { startDate: true, endDate: true, value: true },
          orderBy: { startDate: 'asc' },
        },
      },
    });
    return IndexValuesUsedBuilder.build(
      { index, intervals: intervals.map(CurveMapper.intervalToDomain) },
      {
        index,
        steps: forecast.steps.map(IndexForecastMapper.stepToDomain),
      },
    );
  }
}
