import { Injectable } from '@nestjs/common';
import { SimulationNotFoundError } from '@investflow/investment-simulator-application';
import { QueryHandler } from '@investflow/shared-application';
import { Result } from '@investflow/shared-domain';
import { PrismaService } from '@investflow/shared-infrastructure';
import { Prisma } from '@prisma/client';
import {
  BalanceEvolutionMapper,
  balanceEvolutionSelect,
} from '../persistence/balance-evolution.mapper';
import { SimulationQueryError } from './simulation-query.error';

export interface ListSimulationMonthlyBalancesQuery {
  readonly ownerId: string;
  readonly simulationId: string;
}

export interface MonthlyBalanceItem {
  // "YYYY-MM"
  readonly month: string;
  readonly businessDays: number;
  readonly monthGrossEarnings: string;
  // As of the month's last business day.
  readonly accumulatedGrossEarnings: string;
  readonly closingGrossBalance: string;
}

export interface ListSimulationMonthlyBalancesOutput {
  readonly items: readonly MonthlyBalanceItem[];
}

const simulationSelect = {
  result: { select: balanceEvolutionSelect },
} satisfies Prisma.SimulationSelect;

type SimulationRecord = Prisma.SimulationGetPayload<{
  select: typeof simulationSelect;
}>;

@Injectable()
export class ListSimulationMonthlyBalancesQueryHandler
  implements
    QueryHandler<
      ListSimulationMonthlyBalancesQuery,
      ListSimulationMonthlyBalancesOutput
    >
{
  constructor(private readonly prisma: PrismaService) {}

  async execute({
    ownerId,
    simulationId,
  }: ListSimulationMonthlyBalancesQuery): Promise<
    Result<
      ListSimulationMonthlyBalancesOutput,
      SimulationNotFoundError | SimulationQueryError
    >
  > {
    const result = await Result.fromPromise(
      async () => {
        const record = await this.prisma.client.simulation.findFirst({
          where: { id: simulationId, ownerId, deletedAt: null },
          select: simulationSelect,
        });
        return record ? this.toOutput(record) : null;
      },
      (cause) => new SimulationQueryError(cause),
    );
    if (result.isErr()) return result;
    return result.value
      ? Result.ok(result.value)
      : Result.err(new SimulationNotFoundError(simulationId));
  }

  private toOutput({
    result,
  }: SimulationRecord): ListSimulationMonthlyBalancesOutput {
    if (!result) return { items: [] };
    return {
      items: BalanceEvolutionMapper.toDomain(result).months.map((month) => ({
        month: month.month.toIsoString(),
        businessDays: month.businessDays,
        monthGrossEarnings: month.monthGrossEarnings.amount.toFixed(),
        accumulatedGrossEarnings:
          month.accumulatedGrossEarnings.amount.toFixed(),
        closingGrossBalance: month.closingGrossBalance.amount.toFixed(),
      })),
    };
  }
}
