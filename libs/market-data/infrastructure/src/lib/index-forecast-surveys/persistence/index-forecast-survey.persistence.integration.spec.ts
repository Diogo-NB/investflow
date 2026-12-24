import {
  CopomCalendar,
  CopomMeeting,
  EPublishedIndex,
  ForecastMedian,
  IndexForecastSurvey,
} from '@investflow/market-data-domain';
import { Clock } from '@investflow/shared-application';
import {
  CalendarDate,
  CalendarMonth,
  EAppErrorCode,
  UtcInstant,
} from '@investflow/shared-domain';
import {
  PrismaService,
  TransactionalDomainEventRecorder,
  UnitOfWork,
} from '@investflow/shared-infrastructure';
import Decimal from 'decimal.js';
import { PrismaIndexForecastSurveyRepository } from './prisma-index-forecast-survey.repository';

const connectionString = process.env['INTEGRATION_TEST_DATABASE_URL'];
if (!connectionString) {
  throw new Error(
    'INTEGRATION_TEST_DATABASE_URL is not set; run pnpm check:integration',
  );
}

const AT = UtcInstant.ofIso('2099-12-21T14:00:00Z');

function surveyOf(date: string): IndexForecastSurvey {
  return IndexForecastSurvey.create(
    {
      index: EPublishedIndex.IPCA,
      surveyDate: CalendarDate.of(date),
      medians: [
        // The same first day as the year's.
        ForecastMedian.ofMonth(
          CalendarMonth.containing(CalendarDate.of('2100-01-01')),
          new Decimal('-0.0005'),
        ),
        ForecastMedian.ofYear(2100, new Decimal('0.053765')),
      ],
    },
    AT,
  ).value;
}

describe('IndexForecastSurvey PostgreSQL persistence', () => {
  let prisma: PrismaService;
  let unitOfWork: UnitOfWork;
  let repository: PrismaIndexForecastSurveyRepository;
  const clock: Clock = {
    now: () => AT,
    today: () => CalendarDate.of('2099-12-21'),
  };

  async function clean(): Promise<void> {
    const surveys = await prisma.client.indexForecastSurvey.findMany({
      where: { surveyDate: { gte: new Date('2099-01-01') } },
      select: { id: true },
    });
    const ids = surveys.map(({ id }) => id);
    await prisma.client.indexForecastMedian.deleteMany({
      where: { surveyId: { in: ids } },
    });
    await prisma.client.indexForecastSurvey.deleteMany({
      where: { id: { in: ids } },
    });
    await prisma.client.outboxEvent.deleteMany({
      where: { eventType: 'IndexForecastSurveyImported', occurredAt: AT.date },
    });
  }

  const save = (survey: IndexForecastSurvey) =>
    unitOfWork.run(async () => {
      const saved = await repository.save(survey);
      if (saved.isErr()) throw saved.error;
    });

  beforeAll(async () => {
    prisma = new PrismaService({ url: connectionString });
    unitOfWork = new UnitOfWork(prisma);
    await prisma.onModuleInit();
    repository = new PrismaIndexForecastSurveyRepository(
      prisma,
      new TransactionalDomainEventRecorder(clock),
    );
  });

  beforeEach(clean);

  afterAll(async () => {
    try {
      await clean();
    } finally {
      await prisma.onApplicationShutdown();
    }
  });

  it('commits a survey and its event together, and finds the latest', async () => {
    const latest = surveyOf('2099-12-18');
    await save(latest);
    await save(surveyOf('2099-11-20'));

    const found = (await repository.findLatest(EPublishedIndex.IPCA)).value;

    expect(found.id).toBe(latest.id);
    expect(
      found.medians.map(({ period, value }) => [
        period.start.toIsoString(),
        period.end.toIsoString(),
        value.toFixed(),
      ]),
    ).toEqual([
      ['2100-01-01', '2100-01-31', '-0.0005'],
      ['2100-01-01', '2100-12-31', '0.053765'],
    ]);
    const [event] = await prisma.client.outboxEvent.findMany({
      where: { aggregateId: latest.id },
    });
    expect(event.eventType).toBe('IndexForecastSurveyImported');
    expect(event.payload).toMatchObject({
      index: 'IPCA',
      surveyDate: '2099-12-18',
    });
  });

  it('keeps the surveys of each index apart', async () => {
    const calendar = CopomCalendar.of([
      {
        meeting: CopomMeeting.lastOf(2099),
        date: CalendarDate.of('2099-12-09'),
      },
    ]);
    const targetSelic = IndexForecastSurvey.create(
      {
        index: EPublishedIndex.SELIC_TARGET,
        surveyDate: CalendarDate.of('2099-12-18'),
        medians: [
          ForecastMedian.ofMeeting(
            CopomMeeting.lastOf(2100),
            calendar,
            new Decimal('0.115625'),
          ),
        ],
      },
      AT,
    ).value;
    await save(targetSelic);
    await save(surveyOf('2099-12-18'));

    const found = (await repository.findLatest(EPublishedIndex.SELIC_TARGET))
      .value;

    expect(found.id).toBe(targetSelic.id);
    expect(found.medians).toHaveLength(1);
    expect(found.medians[0].equals(targetSelic.medians[0])).toBe(true);
  });

  it('refuses a second survey of the same date, with no event', async () => {
    await save(surveyOf('2099-12-18'));
    const repeated = surveyOf('2099-12-18');

    await expect(save(repeated)).rejects.toMatchObject({
      code: EAppErrorCode.REPOSITORY_SAVE_FAILED,
    });

    expect(
      await prisma.client.outboxEvent.count({
        where: { aggregateId: repeated.id },
      }),
    ).toBe(0);
  });
});
