import {
  SimulationNotFoundError,
  SimulationRepository,
} from '@investflow/investment-simulator-application';
import {
  ESimulationCalculationStatus,
  Simulation,
  SimulationCalculation,
  SimulationCalculationStaleError,
  SimulationResult,
  SimulationRevisionConflictError,
  type TitleTerms,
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
import { TitleTermsMapper } from '../../offers/persistence/title-terms.mapper';
import { BalanceEvolutionMapper } from './balance-evolution.mapper';
import {
  simulationInclude,
  SimulationMapper,
  SimulationPersistenceData,
} from './simulation.mapper';

interface StoredState {
  readonly ownTerms: TitleTerms | null;
  readonly revision: number;
  readonly calculation: SimulationCalculation;
  readonly result: SimulationResult | null;
}

@Injectable()
export class PrismaSimulationRepository
  extends BaseRepository<Simulation>
  implements SimulationRepository
{
  // What each aggregate had when it was read or last saved; a simulation
  // without it is new.
  private readonly storedStates = new WeakMap<Simulation, StoredState>();

  constructor(prisma: PrismaService, events: DomainEventRecorder) {
    super(prisma, events);
  }

  findById(
    id: string,
  ): Promise<
    Result<Simulation, SimulationNotFoundError | RepositoryFindError>
  > {
    return this.find(id, {});
  }

  findOwned(
    id: string,
    ownerId: string,
  ): Promise<
    Result<Simulation, SimulationNotFoundError | RepositoryFindError>
  > {
    return this.find(id, { ownerId });
  }

  findIdsByOffer(
    offerId: string,
  ): Promise<Result<string[], RepositoryFindError>> {
    return this.findIdsWhere({ offerId }, offerId);
  }

  findIdsByForecast(
    forecastId: string,
  ): Promise<Result<string[], RepositoryFindError>> {
    return this.findIdsWhere({ forecastId }, forecastId);
  }

  findIdsOwnedBy(
    ownerId: string,
    ids: readonly string[],
  ): Promise<Result<string[], RepositoryFindError>> {
    return Result.fromPromise(
      async () => {
        const records = await this.prisma.client.simulation.findMany({
          where: { id: { in: [...ids] }, ownerId, deletedAt: null },
          select: { id: true },
        });
        return records.map((record) => record.id);
      },
      (error) => new RepositoryFindError('Simulation', ownerId, error),
    );
  }

  // A request (PENDING) always replaces the calculation row, after the usual
  // revision check on the simulation. An outcome is written only while the
  // row still applies to the simulation revision it was calculated for, and
  // never touches the simulation row.
  protected async persistAggregate(
    simulation: Simulation,
    client: TransactionalPrismaClient,
  ): Promise<void> {
    const stored = this.storedStates.get(simulation);
    const data = SimulationMapper.toPersistence(simulation);

    if (stored === undefined) {
      await client.simulation.create({ data: data.simulation });
      if (simulation.ownTerms) {
        await client.titleTerms.create({
          data: {
            holderId: simulation.id,
            simulationId: simulation.id,
            ...TitleTermsMapper.toPersistence(simulation.ownTerms),
          },
        });
      }
      await client.simulationCalculation.create({ data: data.calculation });
    } else if (
      simulation.calculation !== stored.calculation &&
      !simulation.calculation.isPending
    ) {
      await this.recordOutcome(client, data, stored);
    } else {
      const { count } = await client.simulation.updateMany({
        where: { id: simulation.id, revision: stored.revision },
        data: data.simulation,
      });
      if (count === 0) {
        throw new SimulationRevisionConflictError(
          simulation.id,
          stored.revision,
        );
      }
      if (
        simulation.ownTerms &&
        !stored.ownTerms?.equals(simulation.ownTerms)
      ) {
        const terms = TitleTermsMapper.toPersistence(simulation.ownTerms);
        await client.titleTerms.upsert({
          where: { simulationId: simulation.id },
          create: {
            holderId: simulation.id,
            simulationId: simulation.id,
            ...terms,
          },
          update: terms,
        });
      } else if (!simulation.ownTerms && stored.ownTerms) {
        await client.titleTerms.deleteMany({
          where: { simulationId: simulation.id },
        });
      }
      if (simulation.calculation !== stored.calculation) {
        const { simulationId, ...calculation } = data.calculation;
        await client.simulationCalculation.upsert({
          where: { simulationId },
          create: data.calculation,
          update: calculation,
        });
      }
    }

    if (simulation.result && simulation.result !== stored?.result) {
      await this.replaceResult(client, simulation.id, simulation.result);
    }
    this.remember(simulation);
  }

  private async replaceResult(
    client: TransactionalPrismaClient,
    simulationId: string,
    result: SimulationResult,
  ): Promise<void> {
    const values = SimulationMapper.resultToPersistence(result);
    await client.simulationResultMonthlyBalance.deleteMany({
      where: { simulationId },
    });
    await client.simulationResult.upsert({
      where: { simulationId },
      create: { simulationId, ...values },
      update: values,
    });
    await client.simulationResultMonthlyBalance.createMany({
      data: BalanceEvolutionMapper.toPersistence(
        simulationId,
        result.projection.balanceEvolution,
      ),
    });
  }

  // The outcome is of the simulation revision read, which the calculation read
  // with it can be ahead of: they are separate statements, and an edit can
  // commit in between. A failure is recorded only over the calculation the use case read: the
  // dead-letter consumer and the worker read different queues, so an outcome
  // can land in between. Every transition sets changedAt.
  private async recordOutcome(
    client: TransactionalPrismaClient,
    data: SimulationPersistenceData,
    stored: StoredState,
  ): Promise<void> {
    const { simulationId, ...calculation } = data.calculation;
    const { revision: simulationRevision } = stored;
    const { count } = await client.simulationCalculation.updateMany({
      where: {
        simulationId,
        simulationRevision,
        ...(calculation.status === ESimulationCalculationStatus.FAILED && {
          status: stored.calculation.status,
          changedAt: stored.calculation.changedAt.date,
        }),
      },
      data: calculation,
    });
    if (count === 0) {
      throw new SimulationCalculationStaleError(
        simulationId,
        simulationRevision,
      );
    }
  }

  private findIdsWhere(
    premise: Prisma.SimulationWhereInput,
    premiseId: string,
  ): Promise<Result<string[], RepositoryFindError>> {
    return Result.fromPromise(
      async () => {
        const records = await this.prisma.client.simulation.findMany({
          where: { ...premise, deletedAt: null },
          select: { id: true },
        });
        return records.map((record) => record.id);
      },
      (error) => new RepositoryFindError('Simulation', premiseId, error),
    );
  }

  private async find(
    id: string,
    scope: Prisma.SimulationWhereInput,
  ): Promise<
    Result<Simulation, SimulationNotFoundError | RepositoryFindError>
  > {
    const result = await Result.fromPromise(
      async () => {
        const record = await this.prisma.client.simulation.findFirst({
          where: { ...scope, id, deletedAt: null },
          include: simulationInclude,
        });
        return record ? SimulationMapper.toDomain(record) : null;
      },
      (error) => new RepositoryFindError('Simulation', id, error),
    );
    if (result.isErr()) return result;
    if (!result.value) return Result.err(new SimulationNotFoundError(id));
    this.remember(result.value);
    return Result.ok(result.value);
  }

  private remember(simulation: Simulation): void {
    this.storedStates.set(simulation, {
      ownTerms: simulation.ownTerms,
      revision: simulation.revision,
      calculation: simulation.calculation,
      result: simulation.result,
    });
  }
}
