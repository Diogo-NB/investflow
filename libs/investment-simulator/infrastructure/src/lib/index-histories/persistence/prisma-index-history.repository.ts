import { IndexHistoryRepository } from '@investflow/investment-simulator-application';
import {
  IndexHistory,
  IndexHistoryRevisionConflictError,
  EEconomicIndex,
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
  indexHistoryInclude,
  IndexHistoryMapper,
} from './index-history.mapper';

// The migrations create the history of every index, so this one only updates.
@Injectable()
export class PrismaIndexHistoryRepository
  extends BaseRepository<IndexHistory>
  implements IndexHistoryRepository
{
  // The revision each aggregate had when it was read or last saved.
  private readonly storedRevisions = new WeakMap<IndexHistory, number>();

  constructor(prisma: PrismaService, events: DomainEventRecorder) {
    super(prisma, events);
  }

  findById(id: string): Promise<Result<IndexHistory, RepositoryFindError>> {
    return this.findOne({ id });
  }

  findByIndex(
    index: EEconomicIndex,
  ): Promise<Result<IndexHistory, RepositoryFindError>> {
    return this.findOne({ index });
  }

  private async findOne(
    where: Prisma.IndexHistoryWhereUniqueInput,
  ): Promise<Result<IndexHistory, RepositoryFindError>> {
    const found = await Result.fromPromise(
      async () =>
        IndexHistoryMapper.toDomain(
          await this.prisma.client.indexHistory.findUniqueOrThrow({
            where,
            include: indexHistoryInclude,
          }),
        ),
      (error) =>
        new RepositoryFindError(
          'IndexHistory',
          String(where.id ?? where.index),
          error,
        ),
    );
    if (found.isOk()) {
      this.storedRevisions.set(found.value, found.value.revision);
    }
    return found;
  }

  protected async persistAggregate(
    history: IndexHistory,
    client: TransactionalPrismaClient,
  ): Promise<void> {
    const stored = this.storedRevisions.get(history);
    if (stored === undefined) {
      throw new Error(
        `Index history ${history.id} was not read before the save`,
      );
    }
    if (stored === history.revision) return;

    // Mapping first rejects an unrepresentable value before any write.
    const intervals = IndexHistoryMapper.intervalsToPersistence(history);
    const { count } = await client.indexHistory.updateMany({
      where: { id: history.id, revision: stored },
      data: { revision: history.revision },
    });
    if (count === 0)
      throw new IndexHistoryRevisionConflictError(history.id, stored);
    await client.indexHistoryInterval.deleteMany({
      where: { historyId: history.id },
    });
    await client.indexHistoryInterval.createMany({ data: intervals });
    this.storedRevisions.set(history, history.revision);
  }
}
