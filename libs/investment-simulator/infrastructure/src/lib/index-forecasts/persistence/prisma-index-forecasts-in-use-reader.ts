import {
  IndexForecastInUse,
  IndexForecastsInUseReader,
} from '@investflow/investment-simulator-application';
import { EEconomicIndex } from '@investflow/investment-simulator-domain';
import { Result } from '@investflow/shared-domain';
import {
  PrismaService,
  RepositoryFindError,
} from '@investflow/shared-infrastructure';
import { Injectable } from '@nestjs/common';
import { EconomicIndex as PersistedEconomicIndex } from '@prisma/client';
import { IndexForecastMapper } from './index-forecast.mapper';

@Injectable()
export class PrismaIndexForecastsInUseReader
  implements IndexForecastsInUseReader
{
  constructor(private readonly prisma: PrismaService) {}

  findByIndex(
    index: EEconomicIndex,
  ): Promise<Result<readonly IndexForecastInUse[], RepositoryFindError>> {
    return Result.fromPromise(
      async () => {
        const forecasts = await this.prisma.client.indexForecast.findMany({
          where: {
            index: index as PersistedEconomicIndex,
            deletedAt: null,
            simulations: { some: { deletedAt: null } },
          },
          select: {
            id: true,
            steps: {
              select: { startDate: true, value: true },
              orderBy: { startDate: 'asc' },
            },
          },
        });
        return forecasts.map(({ id, steps }) => ({
          id,
          index,
          steps: steps.map(IndexForecastMapper.stepToDomain),
        }));
      },
      (cause) => new RepositoryFindError('IndexForecast', index, cause),
    );
  }
}
