import { EAppErrorCode } from '@investflow/shared-domain';
import { PrismaService } from '@investflow/shared-infrastructure';
import { randomUUID } from 'node:crypto';
import { ListPublishedIndexValuesQueryHandler } from './list-published-index-values.query-handler';

const connectionString = process.env['INTEGRATION_TEST_DATABASE_URL'];
if (!connectionString) {
  throw new Error(
    'INTEGRATION_TEST_DATABASE_URL is not set; run pnpm check:integration',
  );
}

describe('ListPublishedIndexValuesQueryHandler', () => {
  let prisma: PrismaService;
  let handler: ListPublishedIndexValuesQueryHandler;

  async function clean(): Promise<void> {
    await prisma.client.publishedIndexValue.deleteMany();
    await prisma.client.publishedIndexSeries.deleteMany();
  }

  async function store(
    index: 'CDI' | 'USD_PTAX_SELL' | 'IPCA',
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

  const list = (
    startDate: string,
    endDate: string,
    { page = 1, pageSize = 20 } = {},
  ) =>
    handler.execute({
      index: 'USD_PTAX_SELL',
      startDate,
      endDate,
      page,
      pageSize,
    });

  beforeAll(async () => {
    prisma = new PrismaService({ url: connectionString });
    await prisma.onModuleInit();
    handler = new ListPublishedIndexValuesQueryHandler(prisma);
  });

  beforeEach(async () => {
    await clean();
    await store('USD_PTAX_SELL', 2026, [
      ['2026-12-30', '5.6'],
      ['2026-12-31', '5.61'],
    ]);
    await store('USD_PTAX_SELL', 2027, [
      ['2027-01-04', '5.62'],
      ['2027-01-05', '5.63'],
    ]);
    await store('CDI', 2027, [['2027-01-04', '0.1365']]);
  });

  afterAll(async () => {
    try {
      await clean();
    } finally {
      await prisma.onApplicationShutdown();
    }
  });

  it('lists one index across years, oldest first', async () => {
    const result = await list('2026-12-31', '2027-01-04');

    expect(result.value).toEqual({
      index: 'USD_PTAX_SELL',
      unit: 'BRL_PER_USD',
      firstReferenceDate: '2026-12-30',
      items: [
        { referenceDate: '2026-12-31', value: '5.61' },
        { referenceDate: '2027-01-04', value: '5.62' },
      ],
      total: 2,
      page: 1,
      pageSize: 20,
    });
  });

  it('answers a day without a value with the last one before it', async () => {
    const result = await list('2027-01-02', '2027-01-02');

    expect(result.value.items).toEqual([
      { referenceDate: '2026-12-31', value: '5.61' },
    ]);
  });

  it('has nothing before the first stored date', async () => {
    const result = await list('2026-12-01', '2026-12-29');

    expect(result.value).toMatchObject({
      items: [],
      total: 0,
      firstReferenceDate: '2026-12-30',
    });
  });

  it('pages the values', async () => {
    const result = await list('2026-12-30', '2027-01-05', {
      page: 2,
      pageSize: 3,
    });

    expect(result.value).toMatchObject({
      items: [{ referenceDate: '2027-01-05', value: '5.63' }],
      total: 4,
    });
  });

  it('answers any day of a month with its value, and a month not published with the last one', async () => {
    await store('IPCA', 2026, [
      ['2026-10-01', '0.0014'],
      ['2026-11-01', '0.0036'],
    ]);
    const listIpca = (startDate: string, endDate: string) =>
      handler.execute({
        index: 'IPCA',
        startDate,
        endDate,
        page: 1,
        pageSize: 20,
      });

    expect((await listIpca('2026-11-20', '2026-12-23')).value).toMatchObject({
      unit: 'FRACTION_PER_MONTH',
      items: [{ referenceDate: '2026-11-01', value: '0.0036' }],
      total: 1,
    });
    expect((await listIpca('2026-12-05', '2026-12-23')).value.items).toEqual([
      { referenceDate: '2026-11-01', value: '0.0036' },
    ]);
  });

  it('rejects an end before the start', async () => {
    const result = await list('2027-01-05', '2027-01-04');

    expect(result.error.code).toBe(EAppErrorCode.INVALID_CALENDAR_DATE_RANGE);
  });
});
