import type { Mocked } from 'vitest';
import {
  ESimulationCalculationCauseKind,
  ESimulationCalculationStatus,
  InvestmentCalculator,
  SimulationCalculationService,
  SimulationCalculationStaleError,
  SimulationPremiseVersions,
  SimulationResult,
} from '@investflow/investment-simulator-domain';
import { Clock } from '@investflow/shared-application';
import {
  AppError,
  EAppErrorCode,
  Result,
  UtcInstant,
  CalendarDate,
} from '@investflow/shared-domain';
import { CurveNotFoundError } from '../../curves/curve-not-found.error';
import { CurveRepository } from '../../curves/curve.repository';
import { OfferNotFoundError } from '../../offers/offer-not-found.error';
import { OfferRepository } from '../../offers/offer.repository';
import { UserIndexForecastNotFoundError } from '../../user-index-forecasts/user-index-forecast-not-found.error';
import { SimulationNotFoundError } from '../simulation-not-found.error';
import { UserIndexForecastRepository } from '../../user-index-forecasts/user-index-forecast.repository';
import { SimulationCalculationPremisesLoader } from '../shared/simulation-calculation-premises-loader.service';
import { SimulationRepository } from '../simulation.repository';
import {
  catalogOffer,
  cdiCurve,
  ownedSimulation,
  cdiOffer,
} from '../shared/simulation-fixture';
import { CalculateSimulationCommand } from './calculate-simulation.command';
import { CalculateSimulationUseCase } from './calculate-simulation.use-case';

const NOW = UtcInstant.ofIso('2026-10-10T12:00:00Z');
const FAILURE = new AppError('Falhou.', {
  code: EAppErrorCode.REPOSITORY_SAVE_FAILED,
  kind: 'unexpected',
});

const recordedFrom = (premises: SimulationPremiseVersions) =>
  SimulationResult.inputFingerprintFor(premises).toString();

function setup(
  curveId: string | null = null,
  userForecastId: string | null = null,
) {
  const offer = catalogOffer();
  const simulation = ownedSimulation(offer.id, curveId, userForecastId);
  const simulations = {
    findById: vi.fn().mockResolvedValue(Result.ok(simulation)),
    save: vi.fn().mockResolvedValue(Result.ok(undefined)),
  } as unknown as Mocked<SimulationRepository>;
  const offers = {
    findById: vi.fn().mockResolvedValue(Result.ok(offer)),
  } as unknown as Mocked<OfferRepository>;
  const curves = {
    findById: vi.fn(),
  } as unknown as Mocked<CurveRepository>;
  const userForecasts = {
    findById: vi.fn(),
  } as unknown as Mocked<UserIndexForecastRepository>;
  const useCase = new CalculateSimulationUseCase(
    simulations,
    new SimulationCalculationPremisesLoader(offers, curves, userForecasts),
    new SimulationCalculationService(new InvestmentCalculator()),
    { now: () => NOW } as unknown as Clock,
  );
  const execute = () =>
    useCase.execute(CalculateSimulationCommand.of(simulation.id));
  return {
    offer,
    simulation,
    simulations,
    offers,
    curves,
    userForecasts,
    execute,
  };
}

describe('CalculateSimulationUseCase', () => {
  it('records the result and keeps the cause', async () => {
    const { offer, simulation, simulations, execute } = setup();

    expect((await execute()).isOk()).toBe(true);

    expect(simulations.save).toHaveBeenCalledWith(simulation);
    expect(simulation.calculation.status).toBe(
      ESimulationCalculationStatus.CALCULATED,
    );
    expect(simulation.calculation.cause.kind).toBe(
      ESimulationCalculationCauseKind.CREATED,
    );
    expect(simulation.result?.inputFingerprint.toString()).toBe(
      recordedFrom({
        simulationRevision: 1,
        offer,
        indexValues: null,
        investmentDate: CalendarDate.of('2026-01-02'),
      }),
    );
    expect(simulation.result?.calculatedAt).toBe(NOW);
  });

  it('records an uncovered period as invalid without retrying', async () => {
    const curve = cdiCurve(null, '2026-01-05');
    const { simulation, simulations, offers, curves, execute } = setup(
      curve.id,
    );
    offers.findById.mockResolvedValue(Result.ok(cdiOffer()));
    curves.findById.mockResolvedValue(Result.ok(curve));

    expect((await execute()).isOk()).toBe(true);

    expect(simulation.calculation.status).toBe(
      ESimulationCalculationStatus.INVALID,
    );
    expect(simulation.calculation.reason?.code).toBe(
      EAppErrorCode.INVESTMENT_CURVE_COVERAGE_MISSING,
    );
    expect(simulation.calculation.inputFingerprint?.toString()).toBe(
      recordedFrom({
        simulationRevision: 1,
        offer: cdiOffer(),
        indexValues: { kind: 'CURVE', valuesRevision: curve.valuesRevision },
        investmentDate: CalendarDate.of('2026-01-02'),
      }),
    );
    expect(simulations.save).toHaveBeenCalledWith(simulation);
  });

  it.each([
    [
      'offer',
      (deps: ReturnType<typeof setup>) =>
        deps.offers.findById.mockResolvedValue(
          Result.err(new OfferNotFoundError('offer-id')),
        ),
      EAppErrorCode.OFFER_NOT_FOUND,
    ],
    [
      'curve',
      (deps: ReturnType<typeof setup>) =>
        deps.curves.findById.mockResolvedValue(
          Result.err(new CurveNotFoundError('curve-id')),
        ),
      EAppErrorCode.CURVE_NOT_FOUND,
    ],
    [
      'forecast',
      (deps: ReturnType<typeof setup>) => {
        deps.curves.findById.mockResolvedValue(Result.ok(cdiCurve()));
        deps.userForecasts.findById.mockResolvedValue(
          Result.err(new UserIndexForecastNotFoundError('forecast-id')),
        );
      },
      EAppErrorCode.USER_INDEX_FORECAST_NOT_FOUND,
    ],
  ])('records a deleted %s as invalid', async (_, arrange, code) => {
    const deps = setup('curve-id', 'forecast-id');
    arrange(deps);

    expect((await deps.execute()).isOk()).toBe(true);

    expect(deps.simulation.calculation.status).toBe(
      ESimulationCalculationStatus.INVALID,
    );
    expect(deps.simulation.calculation.reason?.code).toBe(code);
    expect(deps.simulation.calculation.inputFingerprint?.toString()).toBe(
      recordedFrom({
        simulationRevision: 1,
        offer: null,
        indexValues: null,
        investmentDate: CalendarDate.of('2026-01-02'),
      }),
    );
  });

  it.each([
    ['a replayed message', () => undefined],
    [
      'a renamed offer',
      (deps: ReturnType<typeof setup>) =>
        deps.offer.markPersisted().edit({ name: 'Renomeada' }, NOW),
    ],
  ])(
    'skips a calculation already recorded for the current inputs after %s',
    async (_, arrange) => {
      const deps = setup();
      expect((await deps.execute()).isOk()).toBe(true);
      const recorded = deps.simulation.result;
      arrange(deps);

      expect((await deps.execute()).isOk()).toBe(true);

      expect(deps.simulations.save).toHaveBeenCalledTimes(1);
      expect(deps.simulation.result).toBe(recorded);
    },
  );

  it('recalculates after an offer terms change', async () => {
    const { offer, simulation, simulations, execute } = setup();
    await execute();
    offer
      .markPersisted()
      .edit({ maturityDate: offer.maturityDate.addDays(-1) }, NOW);

    expect((await execute()).isOk()).toBe(true);

    expect(simulations.save).toHaveBeenCalledTimes(2);
    expect(offer.termsRevision).toBe(2);
    expect(simulation.calculation.inputFingerprint?.toString()).toBe(
      recordedFrom({
        simulationRevision: 1,
        offer,
        indexValues: null,
        investmentDate: CalendarDate.of('2026-01-02'),
      }),
    );
  });

  it('skips an invalid outcome recorded for the current inputs', async () => {
    const curve = cdiCurve(null, '2026-01-05');
    const deps = setup(curve.id);
    deps.offers.findById.mockResolvedValue(Result.ok(cdiOffer()));
    deps.curves.findById.mockResolvedValue(Result.ok(curve));
    await deps.execute();

    expect((await deps.execute()).isOk()).toBe(true);

    expect(deps.simulation.calculation.status).toBe(
      ESimulationCalculationStatus.INVALID,
    );
    expect(deps.simulations.save).toHaveBeenCalledTimes(1);
  });

  it('skips an invalid outcome whose premise is still missing', async () => {
    const deps = setup();
    deps.offers.findById.mockResolvedValue(
      Result.err(new OfferNotFoundError('offer-id')),
    );
    await deps.execute();

    expect((await deps.execute()).isOk()).toBe(true);

    expect(deps.simulations.save).toHaveBeenCalledTimes(1);
  });

  it('calculates a failed calculation again', async () => {
    const { simulation, simulations, execute } = setup();
    simulation.markCalculationFailed(NOW);

    expect((await execute()).isOk()).toBe(true);

    expect(simulations.save).toHaveBeenCalledWith(simulation);
    expect(simulation.calculation.status).toBe(
      ESimulationCalculationStatus.CALCULATED,
    );
  });

  it('acknowledges a deleted simulation without effect', async () => {
    const { simulations, offers, execute } = setup();
    simulations.findById.mockResolvedValue(
      Result.err(new SimulationNotFoundError('simulation-id')),
    );

    expect((await execute()).isOk()).toBe(true);
    expect(offers.findById).not.toHaveBeenCalled();
    expect(simulations.save).not.toHaveBeenCalled();
  });

  it('discards an outcome that a newer change made stale', async () => {
    const { simulations, execute } = setup();
    simulations.save.mockResolvedValue(
      Result.err(new SimulationCalculationStaleError('simulation-id', 1)),
    );

    expect((await execute()).isOk()).toBe(true);
  });

  it('returns technical failures so the queue retries', async () => {
    const { simulations, offers, execute } = setup();
    offers.findById.mockResolvedValue(Result.err(FAILURE));
    expect((await execute()).error).toBe(FAILURE);
    expect(simulations.save).not.toHaveBeenCalled();

    offers.findById.mockResolvedValue(Result.ok(catalogOffer()));
    simulations.findById.mockResolvedValue(Result.err(FAILURE));
    expect((await execute()).error).toBe(FAILURE);
  });

  it('returns a failed save so the queue retries', async () => {
    const { simulations, execute } = setup();
    simulations.save.mockResolvedValue(Result.err(FAILURE));

    expect((await execute()).error).toBe(FAILURE);
  });
});
