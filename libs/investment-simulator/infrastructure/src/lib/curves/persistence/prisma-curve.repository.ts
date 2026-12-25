import { CurveRepository } from '@investflow/investment-simulator-application';
import {
  Curve,
  CurveRevisionConflictError,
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
import { curveInclude, CurveMapper } from './curve.mapper';

// The migrations create the history of every index, so this one only updates.
@Injectable()
export class PrismaCurveRepository
  extends BaseRepository<Curve>
  implements CurveRepository
{
  // The revision each aggregate had when it was read or last saved.
  private readonly storedRevisions = new WeakMap<Curve, number>();

  constructor(prisma: PrismaService, events: DomainEventRecorder) {
    super(prisma, events);
  }

  findById(id: string): Promise<Result<Curve, RepositoryFindError>> {
    return this.findOne({ id });
  }

  findByIndex(
    index: EEconomicIndex,
  ): Promise<Result<Curve, RepositoryFindError>> {
    return this.findOne({ index });
  }

  private async findOne(
    where: Prisma.IndexHistoryWhereUniqueInput,
  ): Promise<Result<Curve, RepositoryFindError>> {
    const found = await Result.fromPromise(
      async () =>
        CurveMapper.toDomain(
          await this.prisma.client.indexHistory.findUniqueOrThrow({
            where,
            include: curveInclude,
          }),
        ),
      (error) =>
        new RepositoryFindError(
          'Curve',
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
    curve: Curve,
    client: TransactionalPrismaClient,
  ): Promise<void> {
    const stored = this.storedRevisions.get(curve);
    if (stored === undefined) {
      throw new Error(`Index history ${curve.id} was not read before the save`);
    }
    if (stored === curve.revision) return;

    // Mapping first rejects an unrepresentable value before any write.
    const intervals = CurveMapper.intervalsToPersistence(curve);
    const { count } = await client.indexHistory.updateMany({
      where: { id: curve.id, revision: stored },
      data: { revision: curve.revision },
    });
    if (count === 0) throw new CurveRevisionConflictError(curve.id, stored);
    await client.indexHistoryInterval.deleteMany({
      where: { historyId: curve.id },
    });
    await client.indexHistoryInterval.createMany({ data: intervals });
    this.storedRevisions.set(curve, curve.revision);
  }
}
