import { PrismaService } from '@investflow/shared-infrastructure';
import { randomUUID } from 'node:crypto';
import { GetLatestPublishedIndexValuesQueryHandler } from './get-latest-published-index-values.query-handler';

const connectionString = process.env['INTEGRATION_TEST_DATABASE_URL'];
if (!connectionString) {
  throw new Error(
    'INTEGRATION_TEST_DATABASE_URL is not set; run pnpm check:integration',
  );
}

describe('GetLatestPublishedIndexValuesQueryHandler', () => {
  let prisma: PrismaService;
  let handler: GetLatestPublishedIndexValuesQueryHandler;

  async function clean(): Promise<void> {
    await prisma.client.publishedIndexValue.deleteMany();
    await prisma.client.publishedIndexSeries.deleteMany();
  }

  async function store(
    index: 'CDI' | 'SELIC' | 'SELIC_TARGET' | 'USD_PTAX_SELL' | 'IPCA',
    year: number,
    values: readonly (readonly [string, string])[],
  ): Promise<void> {
    await prisma.client.publishedIndexSeries.create({
      data: {
        id: randomUUID(),
        index,
        year,
        revision: 1,
        values: {
          create: values.map(([referenceDate, value]) => ({
            referenceDate: new Date(`${referenceDate}T00:00:00.000Z`),
            value,
          })),
        },
      },
    });
  }

  beforeAll(async () => {
    prisma = new PrismaService({ url: connectionString });
    await prisma.onModuleInit();
    handler = new GetLatestPublishedIndexValuesQueryHandler(prisma);
  });

  beforeEach(clean);

  afterAll(async () => {
    try {
      await clean();
    } finally {
      await prisma.onApplicationShutdown();
    }
  });

  it('returns the last value of each index, from its newest year', async () => {
    await store('CDI', 2026, [
      ['2026-12-30', '0.1365'],
      ['2026-12-31', '0.1350'],
    ]);
    await store('CDI', 2027, [
      ['2027-01-04', '0.1340'],
      ['2027-01-05', '0.1325'],
    ]);
    await store('SELIC_TARGET', 2027, [['2027-01-05', '0.1375']]);
    await store('USD_PTAX_SELL', 2027, [
      ['2027-01-04', '5.6'],
      ['2027-01-05', '5.614'],
    ]);

    const result = await handler.execute();

    expect(result.value.items).toEqual([
      {
        index: 'CDI',
        referenceDate: '2027-01-05',
        value: '0.1325',
        unit: 'FRACTION_PER_YEAR',
        changeFromPrevious: {
          value: '-0.0015',
          unit: 'FRACTION_PER_YEAR',
          previousReferenceDate: '2027-01-04',
        },
      },
      {
        index: 'SELIC_TARGET',
        referenceDate: '2027-01-05',
        value: '0.1375',
        unit: 'FRACTION_PER_YEAR',
        changeFromPrevious: null,
      },
      {
        index: 'USD_PTAX_SELL',
        referenceDate: '2027-01-05',
        value: '5.614',
        unit: 'BRL_PER_USD',
        changeFromPrevious: {
          value: '0.0025',
          unit: 'FRACTION_OF_PREVIOUS_VALUE',
          previousReferenceDate: '2027-01-04',
        },
      },
    ]);
  });

  it('compares the first value of a year with the last of the year before', async () => {
    await store('CDI', 2025, [['2025-12-31', '0.1']]);
    await store('CDI', 2026, [['2026-12-31', '0.1365']]);
    await store('CDI', 2027, [['2027-01-04', '0.1365']]);

    const result = await handler.execute();

    expect(result.value.items[0].changeFromPrevious).toEqual({
      value: '0',
      unit: 'FRACTION_PER_YEAR',
      previousReferenceDate: '2026-12-31',
    });
  });

  it('measures a monthly change in points of the month before', async () => {
    await store('IPCA', 2026, [
      ['2026-07-01', '0.0007'],
      ['2026-08-01', '-0.0032'],
    ]);

    const result = await handler.execute();

    expect(result.value.items).toEqual([
      {
        index: 'IPCA',
        referenceDate: '2026-08-01',
        value: '-0.0032',
        unit: 'FRACTION_PER_MONTH',
        changeFromPrevious: {
          value: '-0.0039',
          unit: 'FRACTION_PER_MONTH',
          previousReferenceDate: '2026-07-01',
        },
      },
    ]);
  });

  it('returns nothing while no index has values', async () => {
    const result = await handler.execute();

    expect(result.value.items).toEqual([]);
  });
});
