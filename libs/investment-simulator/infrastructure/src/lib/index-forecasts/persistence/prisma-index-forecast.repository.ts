import {
  IndexForecastNotFoundError,
  IndexForecastRepository,
} from '@investflow/investment-simulator-application';
import {
  EEconomicIndex,
  IndexForecast,
  IndexForecastRevisionConflictError,
} from '@investflow/investment-simulator-domain';
import { DomainEventRecorder, Result } from '@investflow/shared-domain';
import {
  BaseRepository,
  PrismaService,
  RepositoryFindError,
  TransactionalPrismaClient,
} from '@investflow/shared-infrastructure';
import { Injectable } from '@nestjs/common';
import {
  EconomicIndex as PersistedEconomicIndex,
  Prisma,
} from '@prisma/client';
import {
  IndexForecastMapper,
  indexForecastInclude,
  type IndexForecastRecord,
} from './index-forecast.mapper';

@Injectable()
export class PrismaIndexForecastRepository
  extends BaseRepository<IndexForecast>
  implements IndexForecastRepository
{
  // The revision each aggregate had when it was read or last saved; a forecast
  // without one is new.
  private readonly storedRevisions = new WeakMap<IndexForecast, number>();

  constructor(prisma: PrismaService, events: DomainEventRecorder) {
    super(prisma, events);
  }

  findById(
    id: string,
  ): Promise<
    Result<IndexForecast, IndexForecastNotFoundError | RepositoryFindError>
  > {
    return this.findOne({ id }, id);
  }

  findMarketForecast(
    index: EEconomicIndex,
  ): Promise<
    Result<IndexForecast, IndexForecastNotFoundError | RepositoryFindError>
  > {
    return this.findOne(
      { ownerId: null, index: index as PersistedEconomicIndex },
      index,
    );
  }

  findInUseByIndex(
    index: EEconomicIndex,
  ): Promise<Result<readonly IndexForecast[], RepositoryFindError>> {
    return Result.fromPromise(
      async () => {
        const records = await this.prisma.client.indexForecast.findMany({
          where: {
            index: index as PersistedEconomicIndex,
            deletedAt: null,
            simulations: { some: { deletedAt: null } },
          },
          include: indexForecastInclude,
        });
        return records.map((record) => this.restore(record));
      },
      (error) => new RepositoryFindError('IndexForecast', index, error),
    );
  }

  private async findOne(
    where: Prisma.IndexForecastWhereInput,
    identity: string,
  ): Promise<
    Result<IndexForecast, IndexForecastNotFoundError | RepositoryFindError>
  > {
    const result = await Result.fromPromise(
      async () => {
        const record = await this.prisma.client.indexForecast.findFirst({
          where: { ...where, deletedAt: null },
          include: indexForecastInclude,
        });
        return record ? this.restore(record) : null;
      },
      (error) => new RepositoryFindError('IndexForecast', identity, error),
    );
    if (result.isErr()) return result;
    if (!result.value) {
      return Result.err(new IndexForecastNotFoundError(identity));
    }
    return Result.ok(result.value);
  }

  private restore(record: IndexForecastRecord): IndexForecast {
    const forecast = IndexForecastMapper.toDomain(record);
    this.storedRevisions.set(forecast, forecast.revision);
    return forecast;
  }

  protected async persistAggregate(
    forecast: IndexForecast,
    client: TransactionalPrismaClient,
  ): Promise<void> {
    const stored = this.storedRevisions.get(forecast);
    if (stored === forecast.revision) return;

    // Mapping first rejects an unrepresentable value before any write.
    const steps = IndexForecastMapper.stepsToPersistence(forecast);
    const data = IndexForecastMapper.toPersistence(forecast);
    if (stored === undefined) {
      await client.indexForecast.create({ data });
    } else {
      const { count } = await client.indexForecast.updateMany({
        where: { id: forecast.id, revision: stored },
        data,
      });
      if (count === 0) {
        throw new IndexForecastRevisionConflictError(forecast.id, stored);
      }
      await client.indexForecastStep.deleteMany({
        where: { forecastId: forecast.id },
      });
    }
    await client.indexForecastStep.createMany({ data: steps });
    this.storedRevisions.set(forecast, forecast.revision);
  }
}
