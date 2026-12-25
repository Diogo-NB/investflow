import {
  EEconomicIndex,
  IndexValue,
} from '@investflow/investment-simulator-domain';
import {
  CalendarDate,
  EAppErrorCode,
  UtcInstant,
} from '@investflow/shared-domain';
import {
  PrismaService,
  TransactionalDomainEventRecorder,
  UnitOfWork,
} from '@investflow/shared-infrastructure';
import type { Prisma } from '@prisma/client';
import { GetEconomicIndexQueryHandler } from '../../../index-histories/queries/get-economic-index.query-handler';
import { ListEconomicIndexesQueryHandler } from '../../../index-histories/queries/list-economic-indexes.query-handler';
import { PrismaIndexHistoryRepository } from '../prisma-index-history.repository';

const connectionString = process.env['INTEGRATION_TEST_DATABASE_URL'];
if (!connectionString) {
  throw new Error(
    'INTEGRATION_TEST_DATABASE_URL is not set; run pnpm check:integration',
  );
}

const AT = UtcInstant.ofIso('2026-10-11T12:00:00Z');
const INDEX = EEconomicIndex.CDI;
const PRECISE = '0.123456789012345678901234567891';
const utcDate = (iso: string) => CalendarDate.of(iso).toUtcDate();

describe('Published values of an index in PostgreSQL', () => {
  let prisma: PrismaService;
  let unitOfWork: UnitOfWork;
  const events = new TransactionalDomainEventRecorder({
    now: () => AT,
    today: () => CalendarDate.of('2026-10-11'),
  });
  // The migrations create the one row an index has, so each test starts it over
  // and the last gives it back.
  let before: Prisma.IndexHistoryGetPayload<{ include: { intervals: true } }>;

  async function store(
    revision: number,
    data: Prisma.IndexHistoryIntervalCreateManyInput[],
  ) {
    const where = { historyId: before.id };
    await prisma.client.indexHistory.update({
      where: { id: before.id },
      data: { revision },
    });
    await prisma.client.indexHistoryInterval.deleteMany({ where });
    await prisma.client.indexHistoryInterval.createMany({ data });
    await prisma.client.outboxEvent.deleteMany({
      where: { aggregateId: before.id },
    });
  }

  beforeAll(async () => {
    prisma = new PrismaService({ url: connectionString });
    unitOfWork = new UnitOfWork(prisma);
    await prisma.onModuleInit();
    before = await prisma.client.indexHistory.findUniqueOrThrow({
      where: { index: INDEX },
      include: { intervals: true },
    });
  });

  beforeEach(() =>
    store(1, [
      {
        historyId: before.id,
        startDate: utcDate('2026-09-17'),
        endDate: utcDate('2026-10-30'),
        value: '0.1365',
      },
    ]),
  );

  afterAll(async () => {
    try {
      await store(before.revision, before.intervals);
    } finally {
      await prisma.onApplicationShutdown();
    }
  });

  const repository = () => new PrismaIndexHistoryRepository(prisma, events);
  const published = (referenceDate: string, value: string) => ({
    referenceDate: CalendarDate.of(referenceDate),
    value: IndexValue.of(value),
  });
  const eventTypes = async () =>
    (
      await prisma.client.outboxEvent.findMany({
        where: { aggregateId: before.id },
      })
    ).map(({ eventType }) => eventType);

  async function loadedWith(...values: ReturnType<typeof published>[]) {
    const histories = repository();
    const history = (await histories.findByIndex(INDEX)).value;
    history.applyPublishedValues(values, AT);
    return () => unitOfWork.run(() => histories.save(history));
  }

  it('continues the values of an index with all decimal digits', async () => {
    const save = await loadedWith(published('2026-11-03', PRECISE));

    expect((await save()).isOk()).toBe(true);

    const stored = (await repository().findById(before.id)).value;
    expect(stored.index).toBe(INDEX);
    expect(stored.revision).toBe(2);
    expect(
      stored.intervals.map(({ range, value }) => [
        range.start.toIsoString(),
        range.end.toIsoString(),
        value.value.toString(),
      ]),
    ).toEqual([
      ['2026-09-17', '2026-11-02', '0.1365'],
      ['2026-11-03', '2026-11-03', PRECISE],
    ]);
    expect(await eventTypes()).toEqual(['PublishedIndexValuesApplied']);
  });

  it('extends the last interval when the value repeats', async () => {
    const save = await loadedWith(published('2026-11-03', '0.1365'));

    expect((await save()).isOk()).toBe(true);

    const stored = (await repository().findById(before.id)).value;
    expect(stored.intervals).toHaveLength(1);
    expect(stored.lastInterval.range.end.toIsoString()).toBe('2026-11-03');
  });

  it('refuses the second of two concurrent publications', async () => {
    const first = await loadedWith(published('2026-11-03', '0.14'));
    const second = await loadedWith(published('2026-11-03', '0.15'));

    expect((await first()).isOk()).toBe(true);
    expect((await second()).error.code).toBe(
      EAppErrorCode.INDEX_HISTORY_REVISION_CONFLICT,
    );

    const stored = (await repository().findById(before.id)).value;
    expect(stored.lastInterval.value.value.toFixed()).toBe('0.14');
    expect(await eventTypes()).toEqual(['PublishedIndexValuesApplied']);
  });

  it('shows every index, with the values of the one asked for', async () => {
    const save = await loadedWith(published('2026-11-03', '0.14'));
    expect((await save()).isOk()).toBe(true);
    const marketForecast = {
      id: expect.any(String),
      survey: null,
    };

    const listed = (await new ListEconomicIndexesQueryHandler(prisma).execute())
      .value;
    expect(listed.map(({ index }) => index).sort()).toEqual([
      'CDI',
      'IPCA',
      'SELIC',
    ]);
    expect(listed.find(({ index }) => index === INDEX)).toEqual({
      index: 'CDI',
      coverage: { startDate: '2026-09-17', endDate: '2026-11-03' },
      lastValue: '0.14',
      marketForecast,
    });

    const { value } = await new GetEconomicIndexQueryHandler(prisma).execute({
      index: INDEX,
    });
    expect(value).toEqual({
      index: 'CDI',
      coverage: { startDate: '2026-09-17', endDate: '2026-11-03' },
      intervals: [
        { startDate: '2026-09-17', endDate: '2026-11-02', value: '0.1365' },
        { startDate: '2026-11-03', endDate: '2026-11-03', value: '0.14' },
      ],
      marketForecast,
    });
  });
});
