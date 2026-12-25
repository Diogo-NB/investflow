import {
  CalculateSimulationCommand,
  CalculateSimulationUseCase,
  CheckForecastAgainstPublicationCommand,
  CheckForecastAgainstPublicationUseCase,
  CurveRepository,
  RecalculateForecastSimulationsCommand,
  RecalculateForecastSimulationsUseCase,
  RemunerationCodec,
  SimulationCalculationPremisesLoader,
} from '@investflow/investment-simulator-application';
import {
  Curve,
  CurveInterval,
  EEconomicIndex,
  ESimulationCalculationCauseKind,
  ETitleType,
  ForecastStep,
  IndexForecast,
  IndexValue,
  InvestmentCalculator,
  InvestmentInputs,
  Offer,
  RedemptionTerms,
  Simulation,
  SimulationCalculationService,
} from '@investflow/investment-simulator-domain';
import {
  CalendarDate,
  CalendarDateRange,
  EAppErrorCode,
  generateUuid,
  Money,
  UtcInstant,
} from '@investflow/shared-domain';
import {
  PrismaService,
  TransactionalDomainEventRecorder,
  UnitOfWork,
} from '@investflow/shared-infrastructure';
import { PrismaCurveRepository } from '../../../curves/persistence/prisma-curve.repository';
import { PrismaIndexForecastRepository } from '../../../index-forecasts/persistence/prisma-index-forecast.repository';
import { PrismaOfferRepository } from '../../../offers/persistence/prisma-offer.repository';
import { PrismaSimulationResultValidityReader } from '../../persistence/prisma-simulation-result-validity-reader';
import { PrismaSimulationRepository } from '../../persistence/prisma-simulation.repository';

const connectionString = process.env['INTEGRATION_TEST_DATABASE_URL'];
if (!connectionString) {
  throw new Error(
    'INTEGRATION_TEST_DATABASE_URL is not set; run pnpm check:integration',
  );
}

const NOW = UtcInstant.ofIso('2026-12-24T12:00:00Z');
const day = (iso: string) => CalendarDate.of(iso);
const step = (startDate: string, value: string) =>
  ForecastStep.of(day(startDate), IndexValue.of(value));

describe('Check of a forecast against a publication', () => {
  let prisma: PrismaService;
  let unitOfWork: UnitOfWork;
  let curves: PrismaCurveRepository;
  const clock = { now: () => NOW, today: () => day('2026-12-24') };
  const events = new TransactionalDomainEventRecorder(clock);
  const ownerId = `owner-${generateUuid()}`;
  let curveId: string;

  beforeAll(async () => {
    prisma = new PrismaService({ url: connectionString });
    unitOfWork = new UnitOfWork(prisma);
    await prisma.onModuleInit();
    curves = new PrismaCurveRepository(prisma, events);
    // The system curve of an index is shared by every spec, so this one publishes
    // on a curve of its own, which the checks read instead.
    const curve = Curve.create(
      {
        ownerId: null,
        index: EEconomicIndex.IPCA,
        name: 'Integration IPCA',
        intervals: [
          CurveInterval.create(
            CalendarDateRange.of(day('2026-01-01'), day('2026-11-30')),
            IndexValue.of('0.004'),
          ),
        ],
      },
      NOW,
    ).value;
    curveId = curve.id;
    await saved(() => curves.save(curve));
  });

  afterAll(async () => {
    try {
      const simulations = await prisma.client.simulation.findMany({
        where: { ownerId },
        select: { id: true },
      });
      const simulation = { ownerId };
      await prisma.client.simulationCalculation.deleteMany({
        where: { simulation },
      });
      await prisma.client.simulationResultMonthlyBalance.deleteMany({
        where: { result: { simulation } },
      });
      await prisma.client.simulationResult.deleteMany({
        where: { simulation },
      });
      await prisma.client.simulation.deleteMany({ where: simulation });
      const offers = await prisma.client.offer.findMany({
        where: { ownerId },
        select: { id: true },
      });
      await prisma.client.offer.deleteMany({ where: { ownerId } });
      const forecast = { ownerId };
      const forecasts = await prisma.client.indexForecast.findMany({
        where: forecast,
        select: { id: true },
      });
      await prisma.client.indexForecastStep.deleteMany({ where: { forecast } });
      await prisma.client.indexForecast.deleteMany({ where: forecast });
      await prisma.client.curveInterval.deleteMany({ where: { curveId } });
      await prisma.client.curve.deleteMany({ where: { id: curveId } });
      await prisma.client.outboxEvent.deleteMany({
        where: {
          aggregateId: {
            in: [
              curveId,
              ...[...forecasts, ...offers, ...simulations].map(({ id }) => id),
            ],
          },
        },
      });
    } finally {
      await prisma.onApplicationShutdown();
    }
  });

  const forecasts = () => new PrismaIndexForecastRepository(prisma, events);

  async function saved(save: () => ReturnType<CurveRepository['save']>) {
    const result = await unitOfWork.run(save);
    if (result.isErr()) throw result.error;
  }

  // Expects the last value published to go on, so any other contradicts it.
  async function savedForecast() {
    const published = await publishedCurve();
    const { end } = published.lastInterval.range;
    const forecast = IndexForecast.create({
      ownerId,
      index: EEconomicIndex.IPCA,
      name: 'Queda lenta',
      steps: [step('2040-01-01', '0.002')],
      publishedThrough: end,
    }).value;
    await saved(() => forecasts().save(forecast));
    return forecast.id;
  }

  const publishedCurve = async () => (await curves.findById(curveId)).value;
  const load = async (id: string) => (await forecasts().findById(id)).value;

  async function publishNextMonth(value: IndexValue) {
    const curve = await publishedCurve();
    const referenceDate = curve.lastInterval.range.end.addDays(1);
    const applied = curve.applyPublishedValues([{ referenceDate, value }], NOW);
    if (applied.isErr()) throw applied.error;
    await saved(() => curves.save(curve));
    return curve.lastInterval.range.end;
  }

  const lastValue = async () => (await publishedCurve()).lastInterval.value;

  // Contradicts the forecasts that repeat the last value.
  async function publishAnotherValue() {
    const value = IndexValue.of('0.005');
    return publishNextMonth(
      (await lastValue()).equals(value) ? IndexValue.of('0.006') : value,
    );
  }

  const findOwnCurve = (): ReturnType<CurveRepository['findSystemCurve']> =>
    curves.findById(curveId);

  const curvesWith = (findSystemCurve: typeof findOwnCurve): CurveRepository =>
    Object.assign(new PrismaCurveRepository(prisma, events), {
      findSystemCurve,
    });

  // One message, in the transaction that a consumer gives it.
  const check = (id: string, findSystemCurve = findOwnCurve) =>
    unitOfWork.run(() =>
      new CheckForecastAgainstPublicationUseCase(
        forecasts(),
        curvesWith(findSystemCurve),
        clock,
      ).execute(CheckForecastAgainstPublicationCommand.of(id)),
    );

  const eventsOf = async (aggregateId: string) =>
    (await prisma.client.outboxEvent.findMany({ where: { aggregateId } })).map(
      ({ eventType }) => eventType,
    );

  it('raises the revision once when the check comes twice', async () => {
    const id = await savedForecast();
    const publishedThrough = await publishAnotherValue();

    expect((await check(id)).isOk()).toBe(true);
    expect((await check(id)).isOk()).toBe(true);

    const forecast = await load(id);
    expect(forecast.revision).toBe(2);
    expect(forecast.valuesRevision).toBe(2);
    expect(forecast.valuesRevisionPublishedThrough).toEqual(publishedThrough);
    expect(await eventsOf(id)).toEqual(['IndexForecastValuesChanged']);
  });

  it('loses to an edit saved meanwhile, and finds nothing to change on the retry', async () => {
    const id = await savedForecast();
    const publishedThrough = await publishAnotherValue();
    let readByCheck = () => undefined as void;
    // Registered outside the check, so the edit has a transaction of its own.
    const editSaved = new Promise<void>(
      (resolve) => (readByCheck = resolve),
    ).then(async () => {
      const repository = forecasts();
      const forecast = (await repository.findById(id)).value;
      forecast.edit({
        actorId: ownerId,
        steps: [step('2041-01-01', '0.003')],
        publishedThrough,
        occurredAt: NOW,
      });
      await saved(() => repository.save(forecast));
    });

    const refused = await check(id, async () => {
      const curve = await curves.findById(curveId);
      readByCheck();
      await editSaved;
      return curve;
    });
    expect(refused.error.code).toBe(
      EAppErrorCode.INDEX_FORECAST_REVISION_CONFLICT,
    );
    expect((await check(id)).isOk()).toBe(true);

    const forecast = await load(id);
    expect(forecast.steps).toEqual([step('2041-01-01', '0.003')]);
    expect(forecast.revision).toBe(2);
    expect(forecast.valuesRevision).toBe(2);
    expect(forecast.valuesRevisionPublishedThrough).toEqual(publishedThrough);
    expect(await eventsOf(id)).toEqual(['IndexForecastValuesChanged']);
  });

  it('recalculates with the next publication when the check of one is lost', async () => {
    const forecastId = await savedForecast();
    const simulations = () => new PrismaSimulationRepository(prisma, events);
    const offers = new PrismaOfferRepository(prisma, events);
    const offer = Offer.create(
      {
        ownerId,
        titleType: ETitleType.CDB,
        name: 'CDB IPCA + 6%',
        issuerName: 'Banco Local',
        maturityDate: day('2030-01-15'),
        redemptionTerms: RedemptionTerms.create('AT_MATURITY'),
        remunerationTerms: RemunerationCodec.decode({
          kind: 'IPCA_PLUS',
          rate: '0.06',
        }),
      },
      NOW,
    ).value;
    await saved(() => offers.save(offer));
    const created = Simulation.create(
      {
        ownerId,
        offerId: offer.id,
        investment: InvestmentInputs.create({
          principal: Money.of('1000'),
          investmentDate: day('2026-12-24'),
          curveId: null,
          forecastId,
        }),
      },
      { kind: ESimulationCalculationCauseKind.CREATED, actorId: ownerId },
      NOW,
    );
    await saved(() => simulations().save(created));
    const calculate = async () => {
      const calculated = await unitOfWork.run(() =>
        new CalculateSimulationUseCase(
          simulations(),
          new SimulationCalculationPremisesLoader(
            offers,
            curvesWith(findOwnCurve),
            forecasts(),
          ),
          new SimulationCalculationService(new InvestmentCalculator()),
          clock,
        ).execute(CalculateSimulationCommand.of(created.id)),
      );
      if (calculated.isErr()) throw calculated.error;
    };
    const netFinalBalance = async () =>
      (
        await simulations().findById(created.id)
      ).value.result?.projection.net.finalBalance.toString();
    const isSettled = async () =>
      (
        await new PrismaSimulationResultValidityReader(prisma).findOwned(
          ownerId,
          [created.id],
        )
      ).value.get(created.id)?.isSettled;
    await calculate();
    const before = await netFinalBalance();

    // Its check never arrives, so nothing says yet that the result is outdated.
    await publishAnotherValue();
    expect(await isSettled()).toBe(true);

    // This one is what a forecast told of the last would expect.
    await publishNextMonth(await lastValue());
    expect((await check(forecastId)).isOk()).toBe(true);

    expect(await isSettled()).toBe(false);
    expect(await eventsOf(forecastId)).toEqual(['IndexForecastValuesChanged']);
    const requested = await unitOfWork.run(() =>
      new RecalculateForecastSimulationsUseCase(
        simulations(),
        events,
        clock,
      ).execute(RecalculateForecastSimulationsCommand.of(forecastId)),
    );
    expect(requested.value).toBe(1);
    await calculate();
    expect(await isSettled()).toBe(true);
    expect(await netFinalBalance()).not.toBe(before);
  });
});
