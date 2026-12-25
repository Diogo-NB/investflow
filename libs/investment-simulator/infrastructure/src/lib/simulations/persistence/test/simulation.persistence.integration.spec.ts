import {
  CalculateSimulationCommand,
  CalculateSimulationUseCase,
  PUBLISHED_CURVE_NAMES,
  RemunerationCodec,
  SimulationCalculationPremisesLoader,
} from '@investflow/investment-simulator-application';
import {
  EEconomicIndex,
  ETitleType,
  ForecastStep,
  IndexForecast,
  Curve,
  CurveInterval,
  ESimulationCalculationCauseKind,
  ESimulationCalculationStatus,
  IndexValue,
  InvestmentCalculator,
  InvestmentInputs,
  Offer,
  RedemptionTerms,
  Simulation,
  SimulationCalculationCause,
  SimulationCalculationService,
  SimulationResult,
} from '@investflow/investment-simulator-domain';
import {
  CalendarDate,
  CalendarDateRange,
  EAppErrorCode,
  generateUuid,
  Money,
  UtcInstant,
} from '@investflow/shared-domain';
import { Clock } from '@investflow/shared-application';
import {
  PrismaService,
  TransactionalDomainEventRecorder,
  UnitOfWork,
} from '@investflow/shared-infrastructure';
import { Prisma } from '@prisma/client';
import { PrismaCurveRepository } from '../../../curves/persistence/prisma-curve.repository';
import { PrismaOfferRepository } from '../../../offers/persistence/prisma-offer.repository';
import { GetSimulationWorkspaceQueryHandler } from '../../../simulation-workspaces/queries/get-simulation-workspace.query-handler';
import { ListSimulationMonthlyBalancesQueryHandler } from '../../queries/list-simulation-monthly-balances.query-handler';
import { ListSimulationsQueryHandler } from '../../queries/list-simulations.query-handler';
import { PrismaIndexForecastRepository } from '../../../index-forecasts/persistence/prisma-index-forecast.repository';
import { PrismaSimulationRepository } from '../prisma-simulation.repository';
import {
  inputFingerprintSelect,
  PrismaSimulationInputFingerprintReader,
} from '../prisma-simulation-input-fingerprint-reader';
import { PrismaSimulationResultValidityReader } from '../prisma-simulation-result-validity-reader';
import { PrismaSimulationAssumptionsReader } from '../prisma-simulation-assumptions-reader';

const connectionString = process.env['INTEGRATION_TEST_DATABASE_URL'];
if (!connectionString) {
  throw new Error(
    'INTEGRATION_TEST_DATABASE_URL is not set; run pnpm check:integration',
  );
}

// As publishedCurve() leaves every index.
const PUBLISHED_THROUGH = CalendarDate.of('2026-12-31');

const calculation = new SimulationCalculationService(
  new InvestmentCalculator(),
);

// Each save runs in its own unit of work, as a request would.
function inUnitOfWork<R extends { save(aggregate: never): Promise<unknown> }>(
  unitOfWork: UnitOfWork,
  repository: R,
): R {
  const save = repository.save.bind(repository);
  return Object.assign(repository, {
    save: (aggregate: never) => unitOfWork.run(() => save(aggregate)),
  });
}

describe('Simulation PostgreSQL persistence', () => {
  let prisma: PrismaService;
  let unitOfWork: UnitOfWork;
  const clock: Clock = {
    now: () => UtcInstant.ofIso('2026-10-11T12:00:00Z'),
    today: () => CalendarDate.of('2026-10-11'),
  };
  const events = new TransactionalDomainEventRecorder(clock);
  let offers: PrismaOfferRepository;
  let curves: PrismaCurveRepository;
  let simulations: PrismaSimulationRepository;
  let forecasts: PrismaIndexForecastRepository;
  const issuerName = `Integration Simulation Bank ${generateUuid()}`;
  const ownerId = `owner-${generateUuid()}`;
  const curveIds: string[] = [];

  beforeAll(async () => {
    prisma = new PrismaService({ url: connectionString });
    unitOfWork = new UnitOfWork(prisma);
    await prisma.onModuleInit();
    offers = inUnitOfWork(
      unitOfWork,
      new PrismaOfferRepository(prisma, events),
    );
    curves = inUnitOfWork(
      unitOfWork,
      new PrismaCurveRepository(prisma, events),
    );
    forecasts = inUnitOfWork(
      unitOfWork,
      new PrismaIndexForecastRepository(prisma, events),
    );
    simulations = inUnitOfWork(
      unitOfWork,
      new PrismaSimulationRepository(prisma, events),
    );
  });

  afterAll(async () => {
    try {
      const simulation = { ownerId };
      const simulationIds = (
        await prisma.client.simulation.findMany({
          where: simulation,
          select: { id: true },
        })
      ).map(({ id }) => id);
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
      await prisma.client.indexForecastStep.deleteMany({
        where: { forecast: { ownerId } },
      });
      await prisma.client.indexForecast.deleteMany({ where: { ownerId } });
      const offerIds = (
        await prisma.client.offer.findMany({
          where: { OR: [{ issuerName }, { ownerId }] },
          select: { id: true },
        })
      ).map(({ id }) => id);
      await prisma.client.offer.deleteMany({
        where: { id: { in: offerIds } },
      });
      await prisma.client.curveInterval.deleteMany({
        where: { curveId: { in: curveIds } },
      });
      await prisma.client.curve.deleteMany({
        where: { id: { in: curveIds } },
      });
      await prisma.client.outboxEvent.deleteMany({
        where: {
          aggregateId: { in: [...curveIds, ...offerIds, ...simulationIds] },
        },
      });
    } finally {
      await prisma.onApplicationShutdown();
    }
  });

  const at = (iso: string) => UtcInstant.ofIso(`${iso}T12:00:00.000Z`);
  const cause = (
    kind = ESimulationCalculationCauseKind.CREATED,
  ): SimulationCalculationCause => ({ kind, actorId: ownerId });
  const EDITED = cause(ESimulationCalculationCauseKind.SIMULATION_EDITED);

  // A saved simulation of a CDI title over about one year of business days.
  async function savedSimulation(titleType = ETitleType.CDB) {
    const curve = Curve.create(
      {
        ownerId: null,
        index: EEconomicIndex.CDI,
        name: 'Integration CDI',
        intervals: [
          CurveInterval.create(
            CalendarDateRange.of(
              CalendarDate.of('2026-01-01'),
              CalendarDate.of('2026-12-31'),
            ),
            IndexValue.of('0.1415'),
          ),
        ],
      },
      at('2026-10-09'),
    ).value;
    curveIds.push(curve.id);
    const offer = Offer.create(
      {
        ownerId: null,
        titleType,
        name: 'Integration 105% do CDI',
        issuerName,
        maturityDate: CalendarDate.of('2027-01-04'),
        redemptionTerms: RedemptionTerms.create('AT_MATURITY'),
        remunerationTerms: RemunerationCodec.decode({
          kind: 'CDI_PERCENTAGE',
          rate: '1.05',
        }),
      },
      at('2026-10-09'),
    ).value;
    const created = Simulation.create(
      { ownerId, offerId: offer.id, investment: investmentOf(curve) },
      cause(),
      at('2026-10-09'),
    );
    for (const save of [
      () => curves.save(curve),
      () => offers.save(offer),
      () => simulations.save(created),
    ]) {
      expect((await save()).isOk()).toBe(true);
    }
    const simulation = await calculated(created.id, offer, curve, '2026-10-09');
    return { simulation, offer, curve };
  }

  // What the calculation worker does: read, calculate, record, save.
  async function calculated(
    id: string,
    offer: Offer,
    curve: Curve | null,
    iso: string,
    forecast: IndexForecast | null = null,
  ) {
    const simulation = await load(id);
    simulation.recordCalculation(
      calculation.calculate(simulation, { offer, curve, forecast }, at(iso)),
      at(iso),
    );
    expect((await simulations.save(simulation)).isOk()).toBe(true);
    return simulation;
  }

  function investmentOf(curve: Curve, principal = '10000.123456789') {
    return InvestmentInputs.create({
      principal: Money.of(principal),
      investmentDate: CalendarDate.of('2026-01-02'),
      curveId: curve.id,
      forecastId: null,
    });
  }

  // The curve that publishes an index, which every forecast of it reads.
  async function publishedCurve(
    index: EEconomicIndex.CDI | EEconomicIndex.SELIC,
  ) {
    const curve = Curve.create(
      {
        ownerId: null,
        index,
        name: PUBLISHED_CURVE_NAMES[index],
        intervals: [
          CurveInterval.create(
            CalendarDateRange.of(
              CalendarDate.of('2026-01-01'),
              CalendarDate.of('2026-12-31'),
            ),
            IndexValue.of('0.1415'),
          ),
        ],
      },
      at('2026-10-09'),
    ).value;
    curveIds.push(curve.id);
    expect((await curves.save(curve)).isOk()).toBe(true);
    return curve;
  }

  let selic: Promise<Curve> | undefined;
  // Created once: an index has a single published curve.
  const publishedSelic = () => (selic ??= publishedCurve(EEconomicIndex.SELIC));

  async function load(id: string) {
    return (await simulations.findOwned(id, ownerId)).value;
  }

  function fingerprintOf(
    simulationRevision: number,
    offer: Offer,
    curve: Curve,
  ) {
    return SimulationResult.inputFingerprintFor(
      {
        revision: simulationRevision,
        investmentDate: CalendarDate.of('2026-01-02'),
        curveId: curve.id,
        forecastId: null,
      },
      { offer, curve, forecast: null },
    );
  }

  it('restores a simulation only for its owner and while it is not deleted', async () => {
    const { simulation } = await savedSimulation();

    const loaded = await load(simulation.id);
    expect(loaded.offerId).toBe(simulation.offerId);
    expect(loaded.revision).toBe(1);
    expect((await simulations.findById(simulation.id)).isOk()).toBe(true);
    expect(
      (await simulations.findOwned(simulation.id, 'someone-else')).error.code,
    ).toBe(EAppErrorCode.SIMULATION_NOT_FOUND);

    loaded.delete(at('2026-10-13'));
    expect((await simulations.save(loaded)).isOk()).toBe(true);
    expect((await simulations.findById(simulation.id)).error.code).toBe(
      EAppErrorCode.SIMULATION_NOT_FOUND,
    );
  });

  it('saves a new simulation waiting for its calculation with its event', async () => {
    const { offer, curve } = await savedSimulation();
    const created = Simulation.create(
      { ownerId, offerId: offer.id, investment: investmentOf(curve) },
      cause(),
      at('2026-10-09'),
    );
    const [event] = created.getDomainEvents();

    expect((await simulations.save(created)).isOk()).toBe(true);

    const loaded = await load(created.id);
    expect(loaded.result).toBeNull();
    expect(loaded.calculation.status).toBe(
      ESimulationCalculationStatus.PENDING,
    );
    expect(loaded.calculation.cause).toEqual(cause());
    expect(
      await prisma.client.outboxEvent.findUnique({
        where: { id: event.eventId },
        select: { eventType: true, aggregateId: true },
      }),
    ).toEqual({
      eventType: 'SimulationCreated',
      aggregateId: created.id,
    });
  });

  it('discards an outcome calculated before a later edit', async () => {
    const { simulation, offer, curve } = await savedSimulation();
    const worker = await load(simulation.id);
    const user = await load(simulation.id);
    user.edit(
      { offerId: offer.id, investment: investmentOf(curve, '20000') },
      EDITED,
      at('2026-10-10'),
    );
    expect((await simulations.save(user)).isOk()).toBe(true);

    worker.recordCalculation(
      calculation.calculate(
        worker,
        { offer, curve, forecast: null },
        at('2026-10-10'),
      ),
      at('2026-10-10'),
    );

    expect((await simulations.save(worker)).error.code).toBe(
      EAppErrorCode.SIMULATION_CALCULATION_STALE,
    );
    const reloaded = await load(simulation.id);
    expect(reloaded.revision).toBe(2);
    expect(reloaded.calculation.status).toBe(
      ESimulationCalculationStatus.PENDING,
    );
    expect(reloaded.calculation.cause).toEqual(EDITED);
    expect(reloaded.calculation.inputFingerprint).toBeNull();
    expect(
      reloaded.result?.inputFingerprint.equals(fingerprintOf(1, offer, curve)),
    ).toBe(true);
  });

  it('records a failure only over the calculation it read', async () => {
    const { simulation, offer, curve } = await savedSimulation();
    const requested = await load(simulation.id);
    requested.requestCalculation(
      cause(ESimulationCalculationCauseKind.RETRY_REQUESTED),
      at('2026-10-10'),
    );
    expect((await simulations.save(requested)).isOk()).toBe(true);
    const deadLetter = await load(simulation.id);
    await calculated(simulation.id, offer, curve, '2026-10-11');

    deadLetter.markCalculationFailed(at('2026-10-12'));

    expect((await simulations.save(deadLetter)).error.code).toBe(
      EAppErrorCode.SIMULATION_CALCULATION_STALE,
    );
    expect((await load(simulation.id)).calculation.status).toBe(
      ESimulationCalculationStatus.CALCULATED,
    );

    const outcome = await load(simulation.id);
    outcome.markCalculationFailed(at('2026-10-12'));
    expect((await simulations.save(outcome)).isOk()).toBe(true);
    const failed = await load(simulation.id);
    expect(failed.calculation.status).toBe(ESimulationCalculationStatus.FAILED);
    expect(failed.calculation.inputFingerprint).toBeNull();

    const pending = await load(simulation.id);
    pending.requestCalculation(EDITED, at('2026-10-12'));
    expect((await simulations.save(pending)).isOk()).toBe(true);
    const failing = await load(simulation.id);
    failing.markCalculationFailed(at('2026-10-13'));
    expect((await simulations.save(failing)).isOk()).toBe(true);
    expect((await load(simulation.id)).calculation.status).toBe(
      ESimulationCalculationStatus.FAILED,
    );
  });

  it('restores a full year of months exactly', async () => {
    const { simulation } = await savedSimulation();
    const result = simulation.result!.projection;
    expect(result.term.businessDays).toBeGreaterThan(240);

    const loaded = (await load(simulation.id)).result;

    expect(
      loaded?.inputFingerprint.equals(simulation.result!.inputFingerprint),
    ).toBe(true);
    expect(loaded?.calculatedAt.equals(at('2026-10-09'))).toBe(true);
    expect(loaded?.projection.equals(result)).toBe(true);
    expect(loaded?.projection.net.finalBalance.amount.toFixed()).toBe(
      result.net.finalBalance.amount.toFixed(),
    );
  });

  it('restores a Tesouro with its custody fee and the day it is paid', async () => {
    const offer = Offer.create(
      {
        // Its issuer is fixed, so the cleanup finds it by owner.
        ownerId,
        titleType: ETitleType.TREASURY_BOND,
        name: null,
        issuerName: null,
        maturityDate: CalendarDate.of('2026-01-01'),
        redemptionTerms: RedemptionTerms.create('DAILY'),
        remunerationTerms: RemunerationCodec.decode({
          kind: 'PREFIXED',
          rate: '0.0968',
        }),
      },
      at('2026-10-09'),
    ).value;
    expect((await offers.save(offer)).isOk()).toBe(true);
    const created = Simulation.create(
      {
        ownerId,
        offerId: offer.id,
        investment: InvestmentInputs.create({
          principal: Money.of('10000'),
          investmentDate: CalendarDate.of('2024-01-16'),
          curveId: null,
          forecastId: null,
        }),
      },
      cause(),
      at('2026-10-09'),
    );
    expect((await simulations.save(created)).isOk()).toBe(true);
    const { result } = await calculated(created.id, offer, null, '2026-10-09');

    const loaded = (await load(created.id)).result?.projection;

    expect(loaded?.equals(result!.projection)).toBe(true);
    expect(loaded?.custodyFee.amount.toFixed(2)).toBe('43.08');
    expect(loaded?.net.finalBalance.amount.toFixed(2)).toBe('11598.72');
    expect(loaded?.term.paymentDate.toIsoString()).toBe('2026-01-02');
    const row = await prisma.client.simulationResult.findUniqueOrThrow({
      where: { simulationId: created.id },
    });
    // The workspace reads the payment date from these two columns.
    expect(
      CalendarDate.fromUtcDate(row.investmentDate)
        .value.addDays(row.holdingPeriodCalendarDays)
        .toIsoString(),
    ).toBe('2026-01-02');
  });

  it('stores an LCI income tax exemption as a null rate', async () => {
    const { simulation, offer, curve } = await savedSimulation(ETitleType.LCI);

    const reloaded = (await load(simulation.id)).result;
    const loaded = reloaded?.projection;

    expect(
      reloaded?.inputFingerprint.equals(fingerprintOf(1, offer, curve)),
    ).toBe(true);
    expect(loaded?.taxes.incomeTax.rate).toBeNull();
    expect(loaded?.taxes.incomeTax.amount.isZero).toBe(true);
  });

  it('replaces the result and its balances when an edit is calculated', async () => {
    const { simulation, offer, curve } = await savedSimulation();
    const loaded = await load(simulation.id);
    const shorter = Offer.create(
      {
        ownerId,
        titleType: ETitleType.CDB,
        name: 'Integration curta',
        issuerName,
        maturityDate: CalendarDate.of('2026-03-02'),
        redemptionTerms: offer.redemptionTerms,
        remunerationTerms: offer.remunerationTerms,
      },
      at('2026-10-10'),
    ).value;
    expect((await offers.save(shorter)).isOk()).toBe(true);

    loaded.edit(
      { offerId: shorter.id, investment: investmentOf(curve, '20000') },
      EDITED,
      at('2026-10-10'),
    );
    expect((await simulations.save(loaded)).isOk()).toBe(true);
    const recalculated = await calculated(
      simulation.id,
      shorter,
      curve,
      '2026-10-10',
    );

    const reloaded = await load(simulation.id);
    expect(reloaded.revision).toBe(2);
    expect(reloaded.offerId).toBe(shorter.id);
    expect(
      reloaded.result?.inputFingerprint.equals(
        fingerprintOf(2, shorter, curve),
      ),
    ).toBe(true);
    const { balanceEvolution } = reloaded.result!.projection;
    expect(
      balanceEvolution.equals(recalculated.result!.projection.balanceEvolution),
    ).toBe(true);
    expect(balanceEvolution.months).toHaveLength(3);
  });

  it('rejects saving a simulation changed elsewhere since it was read', async () => {
    const { simulation, offer, curve } = await savedSimulation();
    const first = await load(simulation.id);
    const second = await load(simulation.id);
    const edit = (target: Simulation, principal: string) =>
      target.edit(
        { offerId: offer.id, investment: investmentOf(curve, principal) },
        EDITED,
        at('2026-10-10'),
      );

    edit(first, '20000');
    expect((await simulations.save(first)).isOk()).toBe(true);
    edit(second, '30000');

    expect((await simulations.save(second)).error.code).toBe(
      EAppErrorCode.SIMULATION_REVISION_CONFLICT,
    );
    expect(
      (await load(simulation.id)).investment.principal.equals(
        Money.of('20000'),
      ),
    ).toBe(true);
  });

  it('reads the result as unsettled after its offer changes until it is calculated again', async () => {
    const { simulation, offer, curve } = await savedSimulation();
    const validities = new PrismaSimulationResultValidityReader(
      prisma,
      new PrismaSimulationInputFingerprintReader(prisma),
    );
    const workspace = new GetSimulationWorkspaceQueryHandler(
      prisma,
      { today: () => CalendarDate.of('2026-10-16') } as Clock,
      validities,
      new PrismaSimulationAssumptionsReader(prisma),
    );
    const list = new ListSimulationsQueryHandler(prisma, validities);
    const read = async () => ({
      workspace: (
        await workspace.execute({ ownerId, simulationId: simulation.id })
      ).value,
      listed: (
        await list.execute({ ownerId, page: 1, pageSize: 100 })
      ).value.items.find((item) => item.id === simulation.id),
    });

    const before = await read();
    expect(before.workspace.simulation).toEqual({
      id: simulation.id,
      revision: 1,
      investment: {
        principal: '10000.123456789',
        investmentDate: '2026-01-02',
        curveId: curve.id,
        forecastId: null,
      },
    });
    expect(before.workspace.offer).toMatchObject({
      id: offer.id,
      origin: 'SYSTEM',
      revision: 1,
      deleted: false,
    });
    expect(before.workspace.isSettled).toBe(true);
    expect(before.workspace.remainingTerm).toEqual({
      phase: 'RUNNING',
      calendarDays: 80,
      years: 0,
      months: 2,
      days: 19,
    });
    expect(before.workspace.result?.gross.rateOfReturn.annual).toBe(
      simulation.result?.projection.gross.rateOfReturn.annual.toFixed(),
    );
    expect(before.listed).toMatchObject({
      offerName: 'Integration 105% do CDI',
      issuerName,
      maturityDate: '2027-01-04',
      isSettled: true,
    });

    const renamed = (await offers.findById(offer.id)).value;
    renamed.edit({ name: 'Integration renomeada' }, at('2026-10-09'));
    expect((await offers.save(renamed)).isOk()).toBe(true);
    const afterRename = await read();
    expect(afterRename.workspace.isSettled).toBe(true);
    expect(afterRename.listed?.isSettled).toBe(true);

    const edited = (await offers.findById(offer.id)).value;
    edited.edit(
      {
        remunerationTerms: RemunerationCodec.decode({
          kind: 'CDI_PERCENTAGE',
          rate: '1.1',
        }),
      },
      at('2026-10-10'),
    );
    expect((await offers.save(edited)).isOk()).toBe(true);
    const changed = await read();
    expect(changed.workspace.isSettled).toBe(false);
    expect(changed.workspace.result).not.toBeNull();
    expect(changed.listed?.isSettled).toBe(false);

    const loaded = await load(simulation.id);
    loaded.edit(
      { offerId: edited.id, investment: loaded.investment },
      EDITED,
      at('2026-10-11'),
    );
    expect((await simulations.save(loaded)).isOk()).toBe(true);
    const queued = await read();
    expect(queued.workspace.calculation).toEqual({
      status: 'PENDING',
      changedAt: '2026-10-11T12:00:00.000Z',
      cause: { kind: 'SIMULATION_EDITED' },
      reason: null,
    });
    expect(queued.listed?.calculationStatus).toBe('PENDING');
    expect(queued.workspace.isSettled).toBe(false);
    await calculated(simulation.id, edited, curve, '2026-10-11');
    const recalculated = await read();
    expect(recalculated.workspace.calculation.status).toBe('CALCULATED');
    expect(recalculated.workspace.simulation.revision).toBe(1);
    expect(recalculated.workspace.isSettled).toBe(true);
    expect(recalculated.workspace.result?.calculatedAt).toBe(
      '2026-10-11T12:00:00.000Z',
    );
    expect(
      (
        await workspace.execute({
          ownerId: 'someone-else',
          simulationId: simulation.id,
        })
      ).error.code,
    ).toBe(EAppErrorCode.SIMULATION_NOT_FOUND);
  });

  it.each(['offer', 'curve'] as const)(
    'reads the result as unsettled as soon as its %s is deleted',
    async (premise) => {
      const { simulation, offer, curve } = await savedSimulation();
      const saved =
        premise === 'offer'
          ? await offers.save(offer.delete(at('2026-10-10')))
          : await curves.save(curve.delete(at('2026-10-10')));
      expect(saved.isOk()).toBe(true);

      const validity = (
        await new PrismaSimulationResultValidityReader(
          prisma,
          new PrismaSimulationInputFingerprintReader(prisma),
        ).findOwned(ownerId, [simulation.id])
      ).value.get(simulation.id);

      expect(validity).toMatchObject({
        calculationStatus: ESimulationCalculationStatus.CALCULATED,
        isSettled: false,
      });
    },
  );

  it("reads the result validity of the owner's live simulations only", async () => {
    const { simulation, offer, curve } = await savedSimulation();
    const deleted = Simulation.create(
      { ownerId, offerId: offer.id, investment: investmentOf(curve) },
      cause(),
      at('2026-10-09'),
    );
    expect((await simulations.save(deleted)).isOk()).toBe(true);
    expect(
      (
        await simulations.save(
          (await load(deleted.id)).delete(at('2026-10-10')),
        )
      ).isOk(),
    ).toBe(true);
    const reader = new PrismaSimulationResultValidityReader(
      prisma,
      new PrismaSimulationInputFingerprintReader(prisma),
    );
    const ids = [simulation.id, deleted.id, generateUuid()];

    const found = (await reader.findOwned(ownerId, ids)).value;

    expect([...found.keys()]).toEqual([simulation.id]);
    expect(found.get(simulation.id)).toMatchObject({
      calculationStatus: ESimulationCalculationStatus.CALCULATED,
      isResultCurrent: true,
      isSettled: true,
    });
    expect((await reader.findOwned('someone-else', ids)).value.size).toBe(0);
  });

  it('groups the result by month and hides it with its simulation', async () => {
    const { simulation, curve } = await savedSimulation();
    const result = simulation.result?.projection;
    const get = new ListSimulationMonthlyBalancesQueryHandler(prisma);
    const query = { ownerId, simulationId: simulation.id };

    expect((await curves.save(curve.delete(at('2026-10-12')))).isOk()).toBe(
      true,
    );
    const months = (await get.execute(query)).value.items;
    // January 2026 through January 2027, in order, covering every recorded day.
    expect(months.map(({ month }) => month)).toEqual([
      ...Array.from(
        { length: 12 },
        (_, index) => `2026-${String(index + 1).padStart(2, '0')}`,
      ),
      '2027-01',
    ]);
    expect(
      months.reduce((total, { businessDays }) => total + businessDays, 0),
    ).toBe(result?.term.businessDays);
    const total = months.reduce(
      (sum, month) => sum.plus(month.monthGrossEarnings),
      new Prisma.Decimal(0),
    );
    expect(total.equals(result?.gross.earnings.amount.toFixed() ?? '')).toBe(
      true,
    );
    expect(
      (await get.execute({ ...query, ownerId: 'someone-else' })).error.code,
    ).toBe(EAppErrorCode.SIMULATION_NOT_FOUND);

    const loaded = await load(simulation.id);
    expect(
      (await simulations.save(loaded.delete(at('2026-10-13')))).isOk(),
    ).toBe(true);
    expect((await get.execute(query)).error.code).toBe(
      EAppErrorCode.SIMULATION_NOT_FOUND,
    );
  });

  it('finds the live simulations using an offer or a curve', async () => {
    const { simulation, offer, curve } = await savedSimulation();
    const sibling = Simulation.create(
      { ownerId, offerId: offer.id, investment: investmentOf(curve) },
      cause(),
      at('2026-10-09'),
    );
    const deleted = Simulation.create(
      { ownerId, offerId: offer.id, investment: investmentOf(curve) },
      cause(),
      at('2026-10-09'),
    );
    expect((await simulations.save(sibling)).isOk()).toBe(true);
    expect((await simulations.save(deleted)).isOk()).toBe(true);
    const loaded = await load(deleted.id);
    expect(
      (await simulations.save(loaded.delete(at('2026-10-10')))).isOk(),
    ).toBe(true);
    const other = await savedSimulation();

    const byOffer = (await simulations.findIdsByOffer(offer.id)).value;
    const byCurve = (await simulations.findIdsByCurve(curve.id)).value;

    expect([...byOffer].sort()).toEqual([simulation.id, sibling.id].sort());
    expect([...byCurve].sort()).toEqual([simulation.id, sibling.id].sort());
    expect(byOffer).not.toContain(other.simulation.id);
  });

  it('finds the forecasts of an index that a live simulation refers to', async () => {
    const { offer } = await savedSimulation();
    const savedForecast = async (index: EEconomicIndex) => {
      const forecast = IndexForecast.create({
        ownerId,
        index,
        name: 'Queda lenta',
        steps: [
          ForecastStep.of(CalendarDate.of('2027-07-01'), IndexValue.of('0.12')),
          ForecastStep.of(CalendarDate.of('2028-07-01'), IndexValue.of('0.1')),
        ],
        publishedThrough: PUBLISHED_THROUGH,
      }).value;
      expect((await forecasts.save(forecast)).isOk()).toBe(true);
      return forecast;
    };
    const inUse = await savedForecast(EEconomicIndex.CDI);
    const unused = await savedForecast(EEconomicIndex.CDI);
    const simulation = Simulation.create(
      {
        ownerId,
        offerId: offer.id,
        investment: InvestmentInputs.create({
          principal: Money.of('1000'),
          investmentDate: CalendarDate.of('2026-01-02'),
          curveId: null,
          forecastId: inUse.id,
        }),
      },
      cause(),
      at('2026-10-09'),
    );
    expect((await simulations.save(simulation)).isOk()).toBe(true);
    const found = async (index: EEconomicIndex) =>
      (await forecasts.findInUseByIndex(index)).value.filter(({ id }) =>
        [inUse.id, unused.id].includes(id),
      );

    const [forecast, ...others] = await found(EEconomicIndex.CDI);
    expect(others).toEqual([]);
    expect(forecast.id).toBe(inUse.id);
    expect(
      forecast.steps.map(({ startDate, value }) => [
        startDate.toIsoString(),
        value.value.toNumber(),
      ]),
    ).toEqual([
      ['2027-07-01', 0.12],
      ['2028-07-01', 0.1],
    ]);
    expect(await found(EEconomicIndex.SELIC)).toEqual([]);
    forecast.edit(
      ownerId,
      { name: 'Outro nome' },
      PUBLISHED_THROUGH,
      at('2026-10-10'),
    );
    expect((await forecasts.save(forecast)).isOk()).toBe(true);

    const saved = (await simulations.findById(simulation.id)).value;
    expect(
      (await simulations.save(saved.delete(at('2026-10-10')))).isOk(),
    ).toBe(true);
    expect(await found(EEconomicIndex.CDI)).toEqual([]);
  });

  it('keeps a result on a forecast until a value it read changes', async () => {
    const { simulation: onCurve, offer, curve } = await savedSimulation();
    const published = await publishedCurve(EEconomicIndex.CDI);
    const forecast = IndexForecast.create({
      ownerId,
      index: EEconomicIndex.CDI,
      name: 'Queda lenta',
      steps: [
        ForecastStep.of(CalendarDate.of('2027-07-01'), IndexValue.of('0.12')),
      ],
      publishedThrough: PUBLISHED_THROUGH,
    }).value;
    expect((await forecasts.save(forecast)).isOk()).toBe(true);
    // The title reads until 2 January 2030, after the last published value.
    const longer = (await offers.findById(offer.id)).value;
    longer.edit(
      { maturityDate: CalendarDate.of('2030-01-03') },
      at('2026-10-09'),
    );
    expect((await offers.save(longer)).isOk()).toBe(true);
    const created = Simulation.create(
      {
        ownerId,
        offerId: offer.id,
        investment: InvestmentInputs.create({
          principal: Money.of('1000'),
          investmentDate: CalendarDate.of('2026-01-02'),
          curveId: null,
          forecastId: forecast.id,
        }),
      },
      cause(),
      at('2026-10-09'),
    );
    expect((await simulations.save(created)).isOk()).toBe(true);
    await calculated(created.id, longer, published, '2026-10-09', forecast);
    const validities = new PrismaSimulationResultValidityReader(
      prisma,
      new PrismaSimulationInputFingerprintReader(prisma),
    );
    const isSettled = async () =>
      (await validities.findOwned(ownerId, [created.id])).value.get(created.id)
        ?.isSettled;
    expect(await isSettled()).toBe(true);

    const list = new ListSimulationsQueryHandler(prisma, validities);
    const listed = async (filter: { curveId?: string; forecastId?: string }) =>
      (await list.execute({ ownerId, page: 1, pageSize: 10, ...filter })).value
        .items;
    expect((await listed({ curveId: curve.id })).map(({ id }) => id)).toEqual([
      onCurve.id,
    ]);
    const [onForecast] = await listed({ forecastId: forecast.id });
    expect(onForecast).toMatchObject({
      id: created.id,
      curve: null,
      forecast: { name: 'Queda lenta', origin: 'OWN', deleted: false },
    });
    // Each live simulation is recalculated for its curve or for its forecast.
    expect((await simulations.findIdsByCurve(curve.id)).value).toEqual([
      onCurve.id,
    ]);
    expect((await simulations.findIdsByForecast(forecast.id)).value).toEqual([
      created.id,
    ]);

    const renamed = (await forecasts.findById(forecast.id)).value;
    renamed.edit(
      ownerId,
      { name: 'Queda rápida' },
      PUBLISHED_THROUGH,
      at('2026-10-10'),
    );
    expect((await forecasts.save(renamed)).isOk()).toBe(true);
    expect(await isSettled()).toBe(true);

    const edited = (await forecasts.findById(forecast.id)).value;
    edited.edit(
      ownerId,
      {
        steps: [
          ForecastStep.of(CalendarDate.of('2027-07-01'), IndexValue.of('0.11')),
        ],
      },
      PUBLISHED_THROUGH,
      at('2026-10-10'),
    );
    expect((await forecasts.save(edited)).isOk()).toBe(true);
    expect(await isSettled()).toBe(false);
    await calculated(created.id, longer, published, '2026-10-11', edited);
    expect(await isSettled()).toBe(true);

    const publish = async (date: string, value: string) => {
      const current = (await curves.findById(published.id)).value;
      const applied = current.applyPublishedValues(
        [
          {
            referenceDate: CalendarDate.of(date),
            value: IndexValue.of(value),
          },
        ],
        at('2026-10-12'),
      );
      expect(applied.isOk()).toBe(true);
      expect((await curves.save(current)).isOk()).toBe(true);
    };
    await publish('2027-01-04', '0.1415');
    expect(await isSettled()).toBe(true);
    await publish('2027-01-05', '0.139');
    expect(await isSettled()).toBe(false);
  });

  // The calculation records the fingerprint from what it loaded, and the reader
  // tells from its own query whether that is still current.
  it.each([
    ['a forecast', /offerTerms:1\|indexValues:"2026-01-02=0.1415/],
    ['a curve', /offerTerms:1\|curveValues:1/],
    ['a fixed rate', /offerTerms:1\|curveValues:null/],
    ['a deleted offer', /offerTerms:null\|curveValues:null/],
    ['a deleted curve', /offerTerms:null\|curveValues:null/],
    ['a deleted forecast', /offerTerms:null\|curveValues:null/],
  ] as const)(
    'reads the fingerprint the calculation records on %s',
    async (premise, text) => {
      const { offer: onCdi, curve } = await savedSimulation();
      const isFixed = premise === 'a fixed rate';
      const isOnForecast =
        premise === 'a forecast' || premise === 'a deleted forecast';
      const offer = isFixed
        ? Offer.create(
            {
              ownerId: null,
              titleType: ETitleType.CDB,
              name: 'Integration 12% a.a.',
              issuerName,
              maturityDate: CalendarDate.of('2027-01-04'),
              redemptionTerms: RedemptionTerms.create('AT_MATURITY'),
              remunerationTerms: RemunerationCodec.decode({
                kind: 'PREFIXED',
                rate: '0.12',
              }),
            },
            at('2026-10-09'),
          ).value
        : onCdi;
      if (isFixed) expect((await offers.save(offer)).isOk()).toBe(true);
      const forecast = IndexForecast.create({
        ownerId,
        index: EEconomicIndex.SELIC,
        name: 'Queda lenta',
        steps: [
          ForecastStep.of(CalendarDate.of('2027-01-01'), IndexValue.of('0.12')),
        ],
        publishedThrough: PUBLISHED_THROUGH,
      }).value;
      expect((await forecasts.save(forecast)).isOk()).toBe(true);
      if (isOnForecast) await publishedSelic();
      const simulation = Simulation.create(
        {
          ownerId,
          offerId: offer.id,
          investment: InvestmentInputs.create({
            principal: Money.of('1000'),
            investmentDate: CalendarDate.of('2026-01-02'),
            curveId: isFixed || isOnForecast ? null : curve.id,
            forecastId: isOnForecast ? forecast.id : null,
          }),
        },
        cause(),
        at('2026-10-09'),
      );
      expect((await simulations.save(simulation)).isOk()).toBe(true);
      if (premise === 'a deleted offer') {
        await offers.save(offer.delete(at('2026-10-10')));
      }
      if (premise === 'a deleted curve') {
        await curves.save(curve.delete(at('2026-10-10')));
      }
      if (premise === 'a deleted forecast') {
        // As when the simulation is saved while the forecast is being deleted.
        await forecasts.save(
          forecast.delete(ownerId, 0, at('2026-10-10')).value,
        );
      }

      const calculated = await new CalculateSimulationUseCase(
        simulations,
        new SimulationCalculationPremisesLoader(offers, curves, forecasts),
        calculation,
        clock,
      ).execute(CalculateSimulationCommand.of(simulation.id));
      expect(calculated.isOk()).toBe(true);
      const recorded = (
        await load(simulation.id)
      ).calculation.inputFingerprint?.toString();
      const read = await new PrismaSimulationInputFingerprintReader(
        prisma,
      ).readFor(
        await prisma.client.simulation.findMany({
          where: { id: simulation.id },
          select: inputFingerprintSelect,
        }),
      );

      expect(read.get(simulation.id)?.toString()).toBe(recorded);
      expect(recorded).toMatch(text);
    },
  );

  it('prevents removing an offer or curve that a simulation references', async () => {
    const { offer, curve } = await savedSimulation();

    await expect(
      prisma.client.offer.delete({ where: { id: offer.id } }),
    ).rejects.toThrow();
    await expect(
      prisma.client.curve.delete({ where: { id: curve.id } }),
    ).rejects.toThrow();
  });

  it("searches the owner's simulations by offer name or issuer, ignoring case", async () => {
    const { simulation } = await savedSimulation();
    const list = new ListSimulationsQueryHandler(
      prisma,
      new PrismaSimulationResultValidityReader(
        prisma,
        new PrismaSimulationInputFingerprintReader(prisma),
      ),
    );
    const ids = async (q: string) =>
      (
        await list.execute({ ownerId, page: 1, pageSize: 100, q })
      ).value.items.map((item) => item.id);

    expect(await ids('INTEGRATION 105')).toContain(simulation.id);
    expect(await ids(issuerName.slice(-12).toUpperCase())).toContain(
      simulation.id,
    );
    expect(await ids('Sem correspondência')).toEqual([]);
    expect(
      (
        await list.execute({
          ownerId: `other-${generateUuid()}`,
          page: 1,
          pageSize: 100,
          q: issuerName,
        })
      ).value.total,
    ).toBe(0);
  });

  it('lists by net annual return, simulations without a result last', async () => {
    const { offer, curve } = await savedSimulation(ETitleType.LCI);
    await savedSimulation(ETitleType.CDB);
    const uncalculated = Simulation.create(
      { ownerId, offerId: offer.id, investment: investmentOf(curve) },
      cause(),
      at('2026-10-09'),
    );
    expect((await simulations.save(uncalculated)).isOk()).toBe(true);
    const list = new ListSimulationsQueryHandler(
      prisma,
      new PrismaSimulationResultValidityReader(
        prisma,
        new PrismaSimulationInputFingerprintReader(prisma),
      ),
    );

    const { items, total } = (
      await list.execute({
        ownerId,
        page: 1,
        pageSize: 100,
        sort: 'netAnnualReturn',
      })
    ).value;

    expect(items).toHaveLength(total);
    const firstWithout = items.findIndex((item) => !item.result);
    expect(firstWithout).toBeGreaterThan(0);
    expect(items.slice(firstWithout).every((item) => !item.result)).toBe(true);
    const returns = items
      .slice(0, firstWithout)
      .map((item) => new Prisma.Decimal(item.result?.netAnnualReturn ?? ''));
    returns.slice(1).forEach((value, index) => {
      expect(value.lessThanOrEqualTo(returns[index])).toBe(true);
    });
    // The exempt LCI earns more after taxes than the same CDB.
    expect(items[0].titleType).toBe('LCI');

    const paged = (
      await list.execute({
        ownerId,
        page: 2,
        pageSize: firstWithout,
        sort: 'netAnnualReturn',
      })
    ).value.items;
    expect(paged[0].id).toBe(items[firstWithout].id);
  });
});
