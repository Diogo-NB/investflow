import {
  UserIndexForecastNotFoundError,
  UserIndexForecastRepository,
} from '@investflow/investment-simulator-application';
import {
  UserIndexForecast,
  UserIndexForecastRevisionConflictError,
} from '@investflow/investment-simulator-domain';
import { DomainEventRecorder, Result } from '@investflow/shared-domain';
import {
  BaseRepository,
  PrismaService,
  RepositoryFindError,
  TransactionalPrismaClient,
} from '@investflow/shared-infrastructure';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  UserIndexForecastMapper,
  userIndexForecastInclude,
} from './user-index-forecast.mapper';

@Injectable()
export class PrismaUserIndexForecastRepository
  extends BaseRepository<UserIndexForecast>
  implements UserIndexForecastRepository
{
  // The revision each aggregate had when it was read or last saved; a forecast
  // without one is new.
  private readonly storedRevisions = new WeakMap<UserIndexForecast, number>();

  constructor(prisma: PrismaService, events: DomainEventRecorder) {
    super(prisma, events);
  }

  findById(
    id: string,
  ): Promise<
    Result<
      UserIndexForecast,
      UserIndexForecastNotFoundError | RepositoryFindError
    >
  > {
    return this.findOne({ id });
  }

  findOwned(
    id: string,
    ownerId: string,
  ): Promise<
    Result<
      UserIndexForecast,
      UserIndexForecastNotFoundError | RepositoryFindError
    >
  > {
    return this.findOne({ id, ownerId });
  }

  private async findOne(
    where: Prisma.UserIndexForecastWhereUniqueInput & { readonly id: string },
  ): Promise<
    Result<
      UserIndexForecast,
      UserIndexForecastNotFoundError | RepositoryFindError
    >
  > {
    const result = await Result.fromPromise(
      async () => {
        const record = await this.prisma.client.userIndexForecast.findUnique({
          where: { ...where, deletedAt: null },
          include: userIndexForecastInclude,
        });
        return record ? UserIndexForecastMapper.toDomain(record) : null;
      },
      (error) => new RepositoryFindError('UserIndexForecast', where.id, error),
    );
    if (result.isErr()) return result;
    if (!result.value) {
      return Result.err(new UserIndexForecastNotFoundError(where.id));
    }
    this.storedRevisions.set(result.value, result.value.revision);
    return Result.ok(result.value);
  }

  protected async persistAggregate(
    forecast: UserIndexForecast,
    client: TransactionalPrismaClient,
  ): Promise<void> {
    const stored = this.storedRevisions.get(forecast);
    if (stored === forecast.revision) return;

    // Mapping first rejects an unrepresentable value before any write.
    const steps = UserIndexForecastMapper.stepsToPersistence(forecast);
    const data = UserIndexForecastMapper.toPersistence(forecast);
    if (stored === undefined) {
      await client.userIndexForecast.create({ data });
    } else {
      const { count } = await client.userIndexForecast.updateMany({
        where: { id: forecast.id, revision: stored },
        data,
      });
      if (count === 0) {
        throw new UserIndexForecastRevisionConflictError(forecast.id, stored);
      }
      await client.userIndexForecastStep.deleteMany({
        where: { userForecastId: forecast.id },
      });
    }
    await client.userIndexForecastStep.createMany({ data: steps });
    this.storedRevisions.set(forecast, forecast.revision);
  }
}
