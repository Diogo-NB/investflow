import {
  CalculateSimulationCommand,
  CalculateSimulationUseCase,
  CheckForecastAgainstPublicationCommand,
  CheckForecastAgainstPublicationUseCase,
  IndexHistoryRepository,
  RecalculateForecastSimulationsCommand,
  RecalculateForecastSimulationsUseCase,
  RemunerationCodec,
  SimulationCalculationPremisesLoader,
} from '@investflow/investment-simulator-application';
import {
  IndexHistory,
  IndexValueInterval,
  EEconomicIndex,
  ESimulationCalculationCauseKind,
  ETitleType,
  ForecastStep,
  IndexForecast,
  IndexValue,
  InvestmentCalculator,
  InvestmentInputs,
  Offer,
  TitleTerms,
  RedemptionTerms,
  Simulation,
  SimulationCalculationService,
} from '@investflow/investment-simulator-domain';
import {
  AppError,
  CalendarDate,
  CalendarDateRange,
  EAppErrorCode,
  generateUuid,
  Money,
  Result,
  UtcInstant,
} from '@investflow/shared-domain';
import {
  PrismaService,
  TransactionalDomainEventRecorder,
  UnitOfWork,
} from '@investflow/shared-infrastructure';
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
  const clock = { now: () => NOW, today: () => day('2026-12-24') };
  const events = new TransactionalDomainEventRecorder(clock);
  const ownerId = `owner-${generateUuid()}`;
  // The history of an index is one row that every spec shares, so this one
  // publishes on its own, in memory.
  const published = IndexHistory.reconstitute({
    id: generateUuid(),
    index: EEconomicIndex.IPCA,
    revision: 1,
    intervals: [
      IndexValueInterval.create(
        CalendarDateRange.of(day('2026-01-01'), day('2026-11-30')),
        IndexValue.of('0.004'),
      ),
    ],
  });

  beforeAll(async () => {
    prisma = new PrismaService({ url: connectionString });
    unitOfWork = new UnitOfWork(prisma);
    await prisma.onModuleInit();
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
      await prisma.client.titleTerms.deleteMany({
        where: { simulation: { is: simulation } },
      });
      await prisma.client.simulation.deleteMany({ where: simulation });
      const offers = await prisma.client.offer.findMany({
        where: { ownerId },
        select: { id: true },
      });
      await prisma.client.titleTerms.deleteMany({
        where: { offer: { is: { ownerId } } },
      });
      await prisma.client.offer.deleteMany({ where: { ownerId } });
      const forecast = { ownerId };
      const forecasts = await prisma.client.indexForecast.findMany({
        where: forecast,
        select: { id: true },
      });
      await prisma.client.indexForecastStep.deleteMany({ where: { forecast } });
      await prisma.client.indexForecast.deleteMany({ where: forecast });
      await prisma.client.outboxEvent.deleteMany({
        where: {
          aggregateId: {
            in: [...forecasts, ...offers, ...simulations].map(({ id }) => id),
          },
        },
      });
    } finally {
      await prisma.onApplicationShutdown();
    }
  });

  const forecasts = () => new PrismaIndexForecastRepository(prisma, events);

  async function saved(save: () => Promise<Result<void, AppError>>) {
    const result = await unitOfWork.run(save);
    if (result.isErr()) throw result.error;
  }

  // Expects the last value published to go on, so any other contradicts it.
  async function savedForecast() {
    const forecast = IndexForecast.create({
      ownerId,
      index: EEconomicIndex.IPCA,
      name: 'Queda lenta',
      steps: [step('2040-01-01', '0.002')],
      publishedThrough: published.lastInterval.range.end,
    }).value;
    await saved(() => forecasts().save(forecast));
    return forecast.id;
  }

  const load = async (id: string) => (await forecasts().findById(id)).value;

  function publishNextMonth(value: IndexValue) {
    const referenceDate = published.lastInterval.range.end.addDays(1);
    const applied = published.applyPublishedValues(
      [{ referenceDate, value }],
      NOW,
    );
    if (applied.isErr()) throw applied.error;
    return published.lastInterval.range.end;
  }

  // Contradicts the forecasts that repeat the last value.
  function publishAnotherValue() {
    const value = IndexValue.of('0.005');
    return publishNextMonth(
      published.lastInterval.value.equals(value)
        ? IndexValue.of('0.006')
        : value,
    );
  }

  const readPublished = async () => Result.ok(published);

  const historiesWith = (findByIndex: typeof readPublished) =>
    ({ findByIndex }) as unknown as IndexHistoryRepository;

  // One message, in the transaction that a consumer gives it.
  const check = (id: string, findByIndex = readPublished) =>
    unitOfWork.run(() =>
      new CheckForecastAgainstPublicationUseCase(
        forecasts(),
        historiesWith(findByIndex),
        clock,
      ).execute(CheckForecastAgainstPublicationCommand.of(id)),
    );

  const eventsOf = async (aggregateId: string) =>
    (await prisma.client.outboxEvent.findMany({ where: { aggregateId } })).map(
      ({ eventType }) => eventType,
    );

  it('raises the revision once when the check comes twice', async () => {
    const id = await savedForecast();
    const publishedThrough = publishAnotherValue();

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
    const publishedThrough = publishAnotherValue();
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
      readByCheck();
      await editSaved;
      return Result.ok(published);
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
    const offer = Offer.create({
      ownerId,
      name: 'CDB IPCA + 6%',
      terms: TitleTerms.create({
        titleType: ETitleType.CDB,
        issuerName: 'Banco Local',
        maturityDate: day('2030-01-15'),
        redemptionTerms: RedemptionTerms.create('AT_MATURITY'),
        remunerationTerms: RemunerationCodec.decode({
          kind: 'IPCA_PLUS',
          rate: '0.06',
        }),
      }).value,
      occurredAt: NOW,
    });
    await saved(() => offers.save(offer));
    const created = Simulation.create({
      ownerId,
      termsSource: { offerId: offer.id, ownTerms: null, basedOnOfferId: null },
      investment: InvestmentInputs.create({
        principal: Money.of('1000'),
        investmentDate: day('2026-12-24'),
        forecastId,
      }),
      cause: {
        kind: ESimulationCalculationCauseKind.CREATED,
        actorId: ownerId,
      },
      occurredAt: NOW,
    });
    await saved(() => simulations().save(created));
    const calculate = async () => {
      const calculated = await unitOfWork.run(() =>
        new CalculateSimulationUseCase(
          simulations(),
          new SimulationCalculationPremisesLoader(
            offers,
            historiesWith(readPublished),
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
    publishAnotherValue();
    expect(await isSettled()).toBe(true);

    // This one is what a forecast told of the last would expect.
    publishNextMonth(published.lastInterval.value);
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
