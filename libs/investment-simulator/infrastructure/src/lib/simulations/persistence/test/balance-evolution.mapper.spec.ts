import { BalanceEvolution } from '@investflow/investment-simulator-domain';
import { CalendarDate, Money } from '@investflow/shared-domain';
import { Prisma } from '@prisma/client';
import { BalanceEvolutionMapper } from '../balance-evolution.mapper';

const id = 'a1d7a2a4-7c39-4b8e-9a8f-0d6c1f0b2f11';

describe('BalanceEvolutionMapper', () => {
  it('round-trips the months, each as its first day', () => {
    const evolution = BalanceEvolution.fromDays(Money.of('1000'), [
      { date: CalendarDate.of('2026-01-30'), grossBalance: Money.of('1010') },
      { date: CalendarDate.of('2026-02-02'), grossBalance: Money.of('1030.5') },
    ]);

    const rows = BalanceEvolutionMapper.toPersistence(id, evolution);

    expect(rows).toEqual([
      {
        simulationId: id,
        month: new Date('2026-01-01T00:00:00.000Z'),
        businessDays: 1,
        closingGrossBalance: '1010',
      },
      {
        simulationId: id,
        month: new Date('2026-02-01T00:00:00.000Z'),
        businessDays: 1,
        closingGrossBalance: '1030.5',
      },
    ]);
    const restored = BalanceEvolutionMapper.toDomain({
      principal: new Prisma.Decimal('1000'),
      monthlyBalances: rows.map(
        ({ month, businessDays, closingGrossBalance }) => ({
          month: month as Date,
          businessDays,
          closingGrossBalance: new Prisma.Decimal(String(closingGrossBalance)),
        }),
      ),
    });
    expect(restored.equals(evolution)).toBe(true);
  });
});
