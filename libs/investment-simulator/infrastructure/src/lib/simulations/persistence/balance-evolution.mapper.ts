import { BalanceEvolution } from '@investflow/investment-simulator-domain';
import { CalendarDate, CalendarMonth, Money } from '@investflow/shared-domain';
import { Prisma } from '@prisma/client';

export const balanceEvolutionSelect = {
  principal: true,
  monthlyBalances: {
    select: { month: true, businessDays: true, closingGrossBalance: true },
    orderBy: { month: 'asc' },
  },
} satisfies Prisma.SimulationResultSelect;

type BalanceEvolutionRecord = Prisma.SimulationResultGetPayload<{
  select: typeof balanceEvolutionSelect;
}>;

export class BalanceEvolutionMapper {
  static toDomain({
    principal,
    monthlyBalances,
  }: BalanceEvolutionRecord): BalanceEvolution {
    return BalanceEvolution.fromMonths(
      Money.of(principal.toFixed()),
      monthlyBalances.map(({ month, businessDays, closingGrossBalance }) => ({
        month: CalendarMonth.containing(CalendarDate.fromUtcDate(month).value),
        businessDays,
        closingGrossBalance: Money.of(closingGrossBalance.toFixed()),
      })),
    );
  }

  static toPersistence(
    simulationId: string,
    { months }: BalanceEvolution,
  ): Prisma.SimulationResultMonthlyBalanceCreateManyInput[] {
    return months.map(({ month, businessDays, closingGrossBalance }) => ({
      simulationId,
      month: month.days.start.toUtcDate(),
      businessDays,
      closingGrossBalance: closingGrossBalance.amount.toFixed(),
    }));
  }
}
