import { Injectable } from '@nestjs/common';
import {
  BuildSimulationComparisonQuery,
  BuildSimulationComparisonUseCase,
  SimulationAssumptionsReader,
  SimulationNotFoundError,
} from '@investflow/investment-simulator-application';
import {
  ComparedSimulation,
  SimulationAssumptions,
  SimulationComparison,
} from '@investflow/investment-simulator-domain';
import { Clock, QueryHandler } from '@investflow/shared-application';
import { AppError, CalendarDate, Result } from '@investflow/shared-domain';
import { PrismaService } from '@investflow/shared-infrastructure';
import {
  SimulationWorkspaceProjection,
  SimulationWorkspaceRecord,
  simulationWorkspaceSelect,
  toSimulationWorkspace,
} from '../../simulation-workspaces/queries/simulation-workspace-projection';
import { SimulationComparisonQueryError } from './simulation-comparison-query.error';

export interface GetSimulationComparisonQuery {
  readonly ownerId: string;
  // Distinct, between the comparison's minimum and maximum.
  readonly ids: readonly string[];
}

export interface ComparisonStandingOutput {
  // Ties share a position, and the next one skips: 1, 1, 3.
  readonly position: number;
  readonly isLeader: boolean;
  // Decimal fractions: the leader's net annual return minus this one's.
  readonly netAnnualReturnGap: string;
  // The leader's net final balance minus this one's; null unless
  // areAmountsComparable.
  readonly netBalanceGap: string | null;
}

export interface ComparedSimulationOutput
  extends SimulationWorkspaceProjection {
  // Ranked by the last successful result's net annual return, current or not;
  // null without a result.
  readonly standing: ComparisonStandingOutput | null;
}

export interface GetSimulationComparisonOutput {
  // Every simulation is settled, so the ranking is final.
  readonly isSettled: boolean;
  // Every ranked result has the same principal, investment date, and
  // maturity, so their amounts compare directly.
  readonly areAmountsComparable: boolean;
  // In the requested order.
  readonly simulations: readonly ComparedSimulationOutput[];
}

// The comparison and what each simulation takes for granted come from the
// application in domain terms; this handler reads what the screen shows of each
// and shapes the output.
@Injectable()
export class GetSimulationComparisonQueryHandler
  implements
    QueryHandler<GetSimulationComparisonQuery, GetSimulationComparisonOutput>
{
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly buildComparison: BuildSimulationComparisonUseCase,
    private readonly assumptions: SimulationAssumptionsReader,
  ) {}

  async execute({
    ownerId,
    ids,
  }: GetSimulationComparisonQuery): Promise<
    Result<GetSimulationComparisonOutput, AppError>
  > {
    const comparison = await this.buildComparison.execute(
      BuildSimulationComparisonQuery.of(ownerId, ids),
    );
    if (comparison.isErr()) return comparison;
    const [assumptionsById, records] = await Promise.all([
      this.assumptions.findOwned(ownerId, ids),
      Result.fromPromise(
        async () => {
          const found = await this.prisma.client.simulation.findMany({
            where: { id: { in: [...ids] }, ownerId, deletedAt: null },
            select: simulationWorkspaceSelect,
          });
          return new Map(found.map((record) => [record.id, record]));
        },
        (cause) => new SimulationComparisonQueryError(cause),
      ),
    ]);
    if (assumptionsById.isErr()) return assumptionsById;
    if (records.isErr()) return records;
    // Deleted after the comparison was built.
    const missingId = ids.find(
      (id) => !records.value.has(id) || !assumptionsById.value.has(id),
    );
    if (missingId) return Result.err(new SimulationNotFoundError(missingId));
    return Result.ok(
      this.toOutput({
        comparison: comparison.value,
        records: records.value,
        assumptionsById: assumptionsById.value,
        today: this.clock.today(),
      }),
    );
  }

  private toOutput({
    comparison,
    records,
    assumptionsById,
    today,
  }: {
    readonly comparison: SimulationComparison;
    readonly records: ReadonlyMap<string, SimulationWorkspaceRecord>;
    readonly assumptionsById: ReadonlyMap<string, SimulationAssumptions>;
    readonly today: CalendarDate;
  }): GetSimulationComparisonOutput {
    return {
      isSettled: comparison.isSettled,
      areAmountsComparable: comparison.areAmountsComparable,
      simulations: comparison.simulations.map((simulation) =>
        this.toComparedSimulationOutput({
          comparison,
          simulation,
          record: records.get(simulation.id) as SimulationWorkspaceRecord,
          assumptions: assumptionsById.get(
            simulation.id,
          ) as SimulationAssumptions,
          today,
        }),
      ),
    };
  }

  private toComparedSimulationOutput({
    comparison,
    simulation,
    record,
    assumptions,
    today,
  }: {
    readonly comparison: SimulationComparison;
    readonly simulation: ComparedSimulation;
    readonly record: SimulationWorkspaceRecord;
    readonly assumptions: SimulationAssumptions;
    readonly today: CalendarDate;
  }): ComparedSimulationOutput {
    const standing = comparison.standingOf(simulation.id);
    return {
      ...toSimulationWorkspace({
        record,
        validity: simulation.validity,
        assumptions,
        today,
      }),
      standing: standing && {
        position: standing.position,
        isLeader: standing.isLeader,
        netAnnualReturnGap: standing.netAnnualReturnGap.toFixed(),
        netBalanceGap: standing.netBalanceGap?.amount.toFixed() ?? null,
      },
    };
  }
}
