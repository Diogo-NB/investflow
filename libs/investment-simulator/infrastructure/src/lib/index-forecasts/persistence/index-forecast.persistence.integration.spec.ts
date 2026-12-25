import { BuildIndexForecastValuesUsedUseCase } from '@investflow/investment-simulator-application';
import {
  Curve,
  CurveInterval,
  EEconomicIndex,
  ForecastStep,
  IndexValue,
  IndexForecast,
} from '@investflow/investment-simulator-domain';
import {
  CalendarDate,
  CalendarDateRange,
  EAppErrorCode,
  generateUuid,
  UtcInstant,
} from '@investflow/shared-domain';
import {
  PrismaService,
  TransactionalDomainEventRecorder,
  UnitOfWork,
} from '@investflow/shared-infrastructure';
import type { Prisma } from '@prisma/client';
import { PrismaCurveRepository } from '../../curves/persistence/prisma-curve.repository';
import { GetIndexForecastQueryHandler } from '../queries/get-index-forecast.query-handler';
import { ListIndexForecastsQueryHandler } from '../queries/list-index-forecasts.query-handler';
import { PrismaIndexForecastRepository } from './prisma-index-forecast.repository';

const connectionString = process.env['INTEGRATION_TEST_DATABASE_URL'];
if (!connectionString) {
  throw new Error(
    'INTEGRATION_TEST_DATABASE_URL is not set; run pnpm check:integration',
  );
}

const AT = UtcInstant.ofIso('2026-12-24T12:00:00Z');
const PUBLISHED_THROUGH = CalendarDate.of('2026-12-23');
const PRECISE = '0.123456789012345678901234567891';

const step = (startDate: string, value: string) =>
  ForecastStep.of(CalendarDate.of(startDate), IndexValue.of(value));

describe('Index forecast PostgreSQL persistence', () => {
  let prisma: PrismaService;
  let unitOfWork: UnitOfWork;
  const events = new TransactionalDomainEventRecorder({
    now: () => AT,
    today: () => CalendarDate.of('2026-12-24'),
  });
  const ownerId = generateUuid();
  const createdCurveIds: string[] = [];
  // The market's forecasts come with the migrations, so this gives it back.
  let marketBefore: Prisma.IndexForecastGetPayload<{
    include: { steps: true };
  }> | null = null;

  beforeAll(async () => {
    prisma = new PrismaService({ url: connectionString });
    unitOfWork = new UnitOfWork(prisma);
    await prisma.onModuleInit();
    const curves = new PrismaCurveRepository(prisma, events);
    if ((await curves.findSystemCurve(EEconomicIndex.SELIC, 'SELIC')).isOk()) {
      return;
    }
    const curve = Curve.create(
      {
        ownerId: null,
        index: EEconomicIndex.SELIC,
        name: 'SELIC',
        intervals: [
          CurveInterval.create(
            CalendarDateRange.of(
              CalendarDate.of('2026-01-02'),
              CalendarDate.of('2026-12-23'),
            ),
            IndexValue.of('0.1365'),
          ),
        ],
      },
      AT,
    ).value;
    createdCurveIds.push(curve.id);
    const saved = await unitOfWork.run(() => curves.save(curve));
    if (saved.isErr()) throw saved.error;
  });

  afterAll(async () => {
    try {
      const curveId = { in: createdCurveIds };
      if (marketBefore) {
        const { id, steps, ...data } = marketBefore;
        await prisma.client.indexForecastStep.deleteMany({
          where: { forecastId: id },
        });
        await prisma.client.indexForecast.update({ where: { id }, data });
        await prisma.client.indexForecastStep.createMany({ data: steps });
        await prisma.client.outboxEvent.deleteMany({
          where: { aggregateId: id },
        });
      }
      await prisma.client.indexForecastStep.deleteMany({
        where: { forecast: { ownerId } },
      });
      await prisma.client.indexForecast.deleteMany({ where: { ownerId } });
      await prisma.client.curveInterval.deleteMany({ where: { curveId } });
      await prisma.client.curve.deleteMany({ where: { id: curveId } });
      await prisma.client.outboxEvent.deleteMany({
        where: { aggregateId: curveId },
      });
    } finally {
      await prisma.onApplicationShutdown();
    }
  });

  const repository = () => new PrismaIndexForecastRepository(prisma, events);

  async function savedForecast() {
    const forecast = IndexForecast.create({
      ownerId,
      index: EEconomicIndex.SELIC,
      name: 'Queda lenta',
      steps: [step('2090-07-03', PRECISE), step('2091-07-02', '0.09')],
      publishedThrough: CalendarDate.of('2026-12-22'),
    }).value;
    const saved = await unitOfWork.run(() => repository().save(forecast));
    if (saved.isErr()) throw saved.error;
    return forecast;
  }

  it('keeps every date and digit, and replaces the steps edited', async () => {
    const { id } = await savedForecast();

    const loaded = (await repository().findById(id)).value;
    expect(loaded.steps).toEqual([
      step('2090-07-03', PRECISE),
      step('2091-07-02', '0.09'),
    ]);

    const forecasts = repository();
    const edited = (await forecasts.findById(id)).value;
    expect(edited.valuesRevisionPublishedThrough?.toIsoString()).toBe(
      '2026-12-22',
    );
    edited.edit({
      actorId: ownerId,
      steps: [step('2092-01-02', '0.08')],
      publishedThrough: PUBLISHED_THROUGH,
      occurredAt: AT,
    });
    await unitOfWork.run(() => forecasts.save(edited));

    const reloaded = (await repository().findById(id)).value;
    expect(reloaded.steps).toEqual([step('2092-01-02', '0.08')]);
    expect(reloaded.revision).toBe(2);
    expect(reloaded.valuesRevision).toBe(2);
    expect(reloaded.valuesRevisionPublishedThrough).toEqual(PUBLISHED_THROUGH);
  });

  it('refuses the second of two concurrent edits', async () => {
    const { id } = await savedForecast();
    const [first, second] = [repository(), repository()];
    const forecasts = [
      (await first.findById(id)).value,
      (await second.findById(id)).value,
    ];
    forecasts[0].edit({
      actorId: ownerId,
      name: 'Primeira',
      publishedThrough: PUBLISHED_THROUGH,
      occurredAt: AT,
    });
    forecasts[1].edit({
      actorId: ownerId,
      name: 'Segunda',
      publishedThrough: PUBLISHED_THROUGH,
      occurredAt: AT,
    });

    await unitOfWork.run(() => first.save(forecasts[0]));
    const refused = await unitOfWork.run(() => second.save(forecasts[1]));

    expect(refused.error.code).toBe(
      EAppErrorCode.INDEX_FORECAST_REVISION_CONFLICT,
    );
  });

  it('reports a deleted forecast as missing', async () => {
    const { id } = await savedForecast();
    const forecasts = repository();
    const forecast = (await forecasts.findById(id)).value;
    await unitOfWork.run(() =>
      forecasts.save(
        forecast.delete({
          actorId: ownerId,
          simulationCount: 0,
          occurredAt: AT,
        }).value,
      ),
    );

    expect((await repository().findById(id)).error.code).toBe(
      EAppErrorCode.INDEX_FORECAST_NOT_FOUND,
    );
  });

  it('reads the values a calculation uses, and the summary of the list', async () => {
    const { id } = await savedForecast();
    const handler = new GetIndexForecastQueryHandler(
      new BuildIndexForecastValuesUsedUseCase(
        repository(),
        new PrismaCurveRepository(prisma, events),
      ),
    );

    const { valuesUsed, steps } = (
      await handler.execute({ viewerId: ownerId, forecastId: id })
    ).value;
    expect(steps).toEqual([
      { startDate: '2090-07-03', value: PRECISE },
      { startDate: '2091-07-02', value: '0.09' },
    ]);
    expect(valuesUsed.repeated?.endDate).toBe('2090-07-02');
    expect(valuesUsed.expected).toEqual([
      { startDate: '2090-07-03', endDate: '2091-07-01', value: PRECISE },
      { startDate: '2091-07-02', endDate: null, value: '0.09' },
    ]);

    const listed = await new ListIndexForecastsQueryHandler(prisma).execute({
      viewerId: ownerId,
      index: 'SELIC',
    });
    expect(listed.value[0]).toMatchObject({ origin: 'SYSTEM' });
    expect(listed.value.find((item) => item.id === id)).toMatchObject({
      name: 'Queda lenta',
      origin: 'OWN',
      survey: null,
      stepCount: 2,
      lastStep: { startDate: '2091-07-02', value: '0.09' },
    });
  });

  it('replaces the steps of the market with those of a survey', async () => {
    const forecasts = repository();
    const market = (await forecasts.findMarketForecast(EEconomicIndex.IPCA))
      .value;
    marketBefore = await prisma.client.indexForecast.findUniqueOrThrow({
      where: { id: market.id },
      include: { steps: true },
    });
    expect(market.ownerId).toBeNull();
    market.applySurvey({
      surveyDate: CalendarDate.of('2099-12-18'),
      medians: [
        {
          period: CalendarDateRange.of(
            CalendarDate.of('2099-12-01'),
            CalendarDate.of('2099-12-31'),
          ),
          value: IndexValue.of('0.0041'),
        },
      ],
      publishedThrough: PUBLISHED_THROUGH,
      occurredAt: AT,
    });
    const saved = await unitOfWork.run(() => forecasts.save(market));
    expect(saved.isOk()).toBe(true);

    const stored = (await repository().findMarketForecast(EEconomicIndex.IPCA))
      .value;
    expect(stored.steps).toEqual([step('2099-12-01', '0.0041')]);
    expect(stored.survey?.date.toIsoString()).toBe('2099-12-18');
    expect(stored.survey?.endDate.toIsoString()).toBe('2099-12-31');
  });

  it('keeps one live forecast of the market for each index', async () => {
    await expect(
      prisma.client.indexForecast.create({
        data: {
          id: generateUuid(),
          index: 'IPCA',
          ownerId: null,
          name: 'Outra',
          revision: 1,
          valuesRevision: 1,
        },
      }),
    ).rejects.toThrow();
  });
});
