import {
  PUBLISHED_CURVE_NAMES,
  UserForecastIndexValuePathReader,
  UserIndexForecastNotFoundError,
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
import { UserIndexForecastQueryError } from '../queries/user-index-forecast-query.error';
import { UserIndexForecastMapper } from './user-index-forecast.mapper';

@Injectable()
export class PrismaUserForecastIndexValuePathReader
  implements UserForecastIndexValuePathReader
{
  constructor(private readonly prisma: PrismaService) {}

  async findOwned(
    ownerId: string,
    userForecastId: string,
  ): Promise<
    Result<
      IndexValuePath,
      UserIndexForecastNotFoundError | UserIndexForecastQueryError
    >
  > {
    const path = await Result.fromPromise(
      () => this.read(ownerId, userForecastId),
      (cause) => new UserIndexForecastQueryError(cause),
    );
    if (path.isErr()) return path;
    return path.value
      ? Result.ok(path.value)
      : Result.err(new UserIndexForecastNotFoundError(userForecastId));
  }

  private async read(
    ownerId: string,
    id: string,
  ): Promise<IndexValuePath | null> {
    const forecast = await this.prisma.client.userIndexForecast.findUnique({
      where: { id, ownerId, deletedAt: null },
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
      where: PrismaCurveRepository.systemCurveWhere(
        index,
        PUBLISHED_CURVE_NAMES[index],
      ),
      select: {
        intervals: {
          select: { startDate: true, endDate: true, value: true },
          orderBy: { startDate: 'asc' },
        },
      },
    });
    return IndexValuePathBuilder.followingUserForecast(
      { index, intervals: intervals.map(CurveMapper.intervalToDomain) },
      {
        index,
        steps: forecast.steps.map(UserIndexForecastMapper.stepToDomain),
      },
    );
  }
}
