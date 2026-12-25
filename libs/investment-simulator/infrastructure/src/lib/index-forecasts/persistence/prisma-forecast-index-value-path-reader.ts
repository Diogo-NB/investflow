import {
  ForecastIndexValuePathReader,
  IndexForecastNotFoundError,
} from '@investflow/investment-simulator-application';
import {
  EEconomicIndex,
  IndexValuePath,
  IndexValuePathBuilder,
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
export class PrismaForecastIndexValuePathReader
  implements ForecastIndexValuePathReader
{
  constructor(private readonly prisma: PrismaService) {}

  async findVisible(
    viewerId: string,
    forecastId: string,
  ): Promise<
    Result<IndexValuePath, IndexForecastNotFoundError | IndexForecastQueryError>
  > {
    const path = await Result.fromPromise(
      () => this.read(viewerId, forecastId),
      (cause) => new IndexForecastQueryError(cause),
    );
    if (path.isErr()) return path;
    return path.value
      ? Result.ok(path.value)
      : Result.err(new IndexForecastNotFoundError(forecastId));
  }

  private async read(
    viewerId: string,
    id: string,
  ): Promise<IndexValuePath | null> {
    const forecast = await this.prisma.client.indexForecast.findFirst({
      where: { id, ...visibleForecastWhere(viewerId) },
      select: {
        ownerId: true,
        index: true,
        surveyDate: true,
        surveyEndDate: true,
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
    return IndexValuePathBuilder.build(
      { index, intervals: intervals.map(CurveMapper.intervalToDomain) },
      {
        ownerId: forecast.ownerId,
        index,
        survey: IndexForecastMapper.surveyToDomain(forecast),
        steps: forecast.steps.map(IndexForecastMapper.stepToDomain),
      },
    );
  }
}
