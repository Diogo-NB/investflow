import {
  Curve,
  CurveInterval,
  EEconomicIndex,
  ForecastStep,
  IndexValue,
  UserIndexForecast,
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
import { PrismaCurveRepository } from '../../curves/persistence/prisma-curve.repository';
import { GetUserIndexForecastQueryHandler } from '../queries/get-user-index-forecast.query-handler';
import { ListUserIndexForecastsQueryHandler } from '../queries/list-user-index-forecasts.query-handler';
import { PrismaUserForecastIndexValuePathReader } from './prisma-user-forecast-index-value-path-reader';
import { PrismaUserIndexForecastRepository } from './prisma-user-index-forecast.repository';

const connectionString = process.env['INTEGRATION_TEST_DATABASE_URL'];
if (!connectionString) {
  throw new Error(
    'INTEGRATION_TEST_DATABASE_URL is not set; run pnpm check:integration',
  );
}

const AT = UtcInstant.ofIso('2026-12-24T12:00:00Z');
const PRECISE = '0.123456789012345678901234567891';

const step = (startDate: string, value: string) =>
  ForecastStep.of(CalendarDate.of(startDate), IndexValue.of(value));

describe('User index forecast PostgreSQL persistence', () => {
  let prisma: PrismaService;
  let unitOfWork: UnitOfWork;
  const events = new TransactionalDomainEventRecorder({
    now: () => AT,
    today: () => CalendarDate.of('2026-12-24'),
  });
  const ownerId = generateUuid();
  const createdCurveIds: string[] = [];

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
      await prisma.client.userIndexForecastStep.deleteMany({
        where: { userForecast: { ownerId } },
      });
      await prisma.client.userIndexForecast.deleteMany({ where: { ownerId } });
      await prisma.client.curveInterval.deleteMany({ where: { curveId } });
      await prisma.client.curve.deleteMany({ where: { id: curveId } });
      await prisma.client.outboxEvent.deleteMany({
        where: { aggregateId: curveId },
      });
    } finally {
      await prisma.onApplicationShutdown();
    }
  });

  const repository = () =>
    new PrismaUserIndexForecastRepository(prisma, events);

  async function savedForecast() {
    const forecast = UserIndexForecast.create({
      ownerId,
      index: EEconomicIndex.SELIC,
      name: 'Queda lenta',
      steps: [step('2090-07-03', PRECISE), step('2091-07-02', '0.09')],
    }).value;
    const saved = await unitOfWork.run(() => repository().save(forecast));
    if (saved.isErr()) throw saved.error;
    return forecast;
  }

  it('keeps every date and digit, and replaces the steps edited', async () => {
    const { id } = await savedForecast();

    const loaded = (await repository().findOwned(id, ownerId)).value;
    expect(loaded.steps).toEqual([
      step('2090-07-03', PRECISE),
      step('2091-07-02', '0.09'),
    ]);

    const forecasts = repository();
    const edited = (await forecasts.findById(id)).value;
    edited.edit({ steps: [step('2092-01-02', '0.08')] }, AT);
    await unitOfWork.run(() => forecasts.save(edited));

    const reloaded = (await repository().findById(id)).value;
    expect(reloaded.steps).toEqual([step('2092-01-02', '0.08')]);
    expect(reloaded.revision).toBe(2);
    expect(reloaded.valuesRevision).toBe(2);
  });

  it('refuses the second of two concurrent edits', async () => {
    const { id } = await savedForecast();
    const [first, second] = [repository(), repository()];
    const forecasts = [
      (await first.findById(id)).value,
      (await second.findById(id)).value,
    ];
    forecasts[0].edit({ name: 'Primeira' }, AT);
    forecasts[1].edit({ name: 'Segunda' }, AT);

    await unitOfWork.run(() => first.save(forecasts[0]));
    const refused = await unitOfWork.run(() => second.save(forecasts[1]));

    expect(refused.error.code).toBe(
      EAppErrorCode.USER_INDEX_FORECAST_REVISION_CONFLICT,
    );
  });

  it("reports another user's and a deleted forecast as missing", async () => {
    const { id } = await savedForecast();
    const forecasts = repository();
    const missing = EAppErrorCode.USER_INDEX_FORECAST_NOT_FOUND;
    expect((await forecasts.findOwned(id, 'someone')).error.code).toBe(missing);

    const forecast = (await forecasts.findById(id)).value;
    await unitOfWork.run(() => forecasts.save(forecast.delete(AT)));

    expect((await repository().findById(id)).error.code).toBe(missing);
  });

  it('reads the values a calculation uses, and the summary of the list', async () => {
    const { id } = await savedForecast();
    const handler = new GetUserIndexForecastQueryHandler(
      prisma,
      new PrismaUserForecastIndexValuePathReader(prisma),
    );

    const { valuesUsed, steps } = (
      await handler.execute({ ownerId, userForecastId: id })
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

    const listed = await new ListUserIndexForecastsQueryHandler(prisma).execute(
      { ownerId, index: 'SELIC' },
    );
    expect(listed.value.find((item) => item.id === id)).toMatchObject({
      name: 'Queda lenta',
      stepCount: 2,
      lastStep: { startDate: '2091-07-02', value: '0.09' },
    });
  });
});
