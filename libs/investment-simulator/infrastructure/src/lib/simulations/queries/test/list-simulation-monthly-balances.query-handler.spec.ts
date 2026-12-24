import { EAppErrorCode } from '@investflow/shared-domain';
import { PrismaService } from '@investflow/shared-infrastructure';
import { Prisma } from '@prisma/client';
import { ListSimulationMonthlyBalancesQueryHandler } from '../list-simulation-monthly-balances.query-handler';

const date = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

function setup(record: unknown) {
  const findFirst = vi.fn().mockResolvedValue(record);
  return {
    findFirst,
    handler: new ListSimulationMonthlyBalancesQueryHandler({
      client: { simulation: { findFirst } },
    } as unknown as PrismaService),
  };
}

describe('ListSimulationMonthlyBalancesQueryHandler', () => {
  const MONTHS = [
    {
      month: '2026-01',
      businessDays: 1,
      monthGrossEarnings: '0.1',
      accumulatedGrossEarnings: '0.1',
      closingGrossBalance: '1000.1',
    },
    {
      month: '2026-02',
      businessDays: 2,
      monthGrossEarnings: '0.500000000000001',
      accumulatedGrossEarnings: '0.600000000000001',
      closingGrossBalance: '1000.600000000000001',
    },
  ];
  const execute = (handler: ListSimulationMonthlyBalancesQueryHandler) =>
    handler.execute({ ownerId: 'owner', simulationId: 'simulation' });

  it('derives the earnings from the closing balances of the months', async () => {
    const { findFirst, handler } = setup({
      result: {
        principal: new Prisma.Decimal('1000'),
        monthlyBalances: [
          {
            month: date('2026-01-01'),
            businessDays: 1,
            closingGrossBalance: new Prisma.Decimal('1000.1'),
          },
          {
            month: date('2026-02-01'),
            businessDays: 2,
            closingGrossBalance: new Prisma.Decimal('1000.600000000000001'),
          },
        ],
      },
    });

    expect((await execute(handler)).value.items).toEqual(MONTHS);
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'simulation', ownerId: 'owner', deletedAt: null },
      }),
    );
  });

  it('lists nothing for a simulation without a result', async () => {
    const { handler } = setup({ result: null });

    const result = await handler.execute({
      ownerId: 'owner',
      simulationId: 'simulation',
    });

    expect(result.value.items).toEqual([]);
  });

  it('reports a missing simulation and maps read failures', async () => {
    const { findFirst, handler } = setup(null);
    expect(
      (
        await handler.execute({
          ownerId: 'owner',
          simulationId: 'simulation',
        })
      ).error.code,
    ).toBe(EAppErrorCode.SIMULATION_NOT_FOUND);
    findFirst.mockRejectedValue(new Error('database'));
    expect(
      (
        await handler.execute({
          ownerId: 'owner',
          simulationId: 'simulation',
        })
      ).error.code,
    ).toBe(EAppErrorCode.SIMULATION_QUERY_FAILED);
  });
});
