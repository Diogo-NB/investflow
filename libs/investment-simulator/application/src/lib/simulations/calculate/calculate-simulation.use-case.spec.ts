import type { Mocked } from 'vitest';
import {
  EEconomicIndex,
  ESimulationCalculationCauseKind,
  ESimulationCalculationStatus,
  InvestmentCalculator,
  SimulationCalculationService,
  SimulationCalculationStaleError,
  FoundPremises,
  IndexForecast,
  Simulation,
  SimulationResult,
  type Offer,
} from '@investflow/investment-simulator-domain';
import { Clock } from '@investflow/shared-application';
import {
  AppError,
  CalendarDate,
  EAppErrorCode,
  Result,
  UtcInstant,
} from '@investflow/shared-domain';
import { IndexHistoryRepository } from '../../index-histories/index-history.repository';
import { OfferNotFoundError } from '../../offers/offer-not-found.error';
import { OfferRepository } from '../../offers/offer.repository';
import { IndexForecastNotFoundError } from '../../index-forecasts/index-forecast-not-found.error';
import { SimulationNotFoundError } from '../simulation-not-found.error';
import { IndexForecastRepository } from '../../index-forecasts/index-forecast.repository';
import { SimulationCalculationPremisesLoader } from '../shared/simulation-calculation-premises-loader.service';
import { SimulationRepository } from '../simulation.repository';
import {
  catalogOffer,
  publishedIndexHistory,
  ownedSimulation,
  cdiOffer,
} from '../shared/simulation-fixture';
import { marketForecast } from '../../index-forecasts/shared/index-forecast-fixture';
import { CalculateSimulationCommand } from './calculate-simulation.command';
import { CalculateSimulationUseCase } from './calculate-simulation.use-case';

const NOW = UtcInstant.ofIso('2026-10-10T12:00:00Z');
const FAILURE = new AppError('Falhou.', {
  code: EAppErrorCode.REPOSITORY_SAVE_FAILED,
  kind: 'unexpected',
});

// What the first revision of a simulation records, given what was found.
const recordedFrom = (
  { investment: { investmentDate, forecastId } }: Simulation,
  found: Partial<Omit<FoundPremises, 'offer'>> & { offer?: Offer },
) =>
  SimulationResult.inputFingerprintFor(
    { revision: 1, investmentDate, forecastId },
    {
      offer: null,
      forecast: null,
      ...found,
      titleType: found.offer?.titleType ?? null,
    },
  ).toString();

function setup(forecastId: string | null = null) {
  const offer = catalogOffer();
  const simulation = ownedSimulation({
    offerId: offer.id,
    forecastId,
  });
  const simulations = {
    findById: vi.fn().mockResolvedValue(Result.ok(simulation)),
    save: vi.fn().mockResolvedValue(Result.ok(undefined)),
  } as unknown as Mocked<SimulationRepository>;
  const offers = {
    findById: vi.fn().mockResolvedValue(Result.ok(offer)),
  } as unknown as Mocked<OfferRepository>;
  const histories = {
    findByIndex: vi.fn(),
  } as unknown as Mocked<IndexHistoryRepository>;
  const forecasts = {
    findById: vi.fn(),
  } as unknown as Mocked<IndexForecastRepository>;
  const useCase = new CalculateSimulationUseCase(
    simulations,
    new SimulationCalculationPremisesLoader(offers, histories, forecasts),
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
    histories,
    forecasts,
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
      recordedFrom(simulation, { offer }),
    );
    expect(simulation.result?.calculatedAt).toBe(NOW);
  });

  it('reads the published values of the index of a forecast', async () => {
    const forecast = marketForecast();
    const { simulation, offers, histories, forecasts, execute } = setup(
      forecast.id,
    );
    offers.findById.mockResolvedValue(Result.ok(cdiOffer()));
    forecasts.findById.mockResolvedValue(Result.ok(forecast));
    histories.findByIndex.mockResolvedValue(Result.ok(publishedIndexHistory()));

    expect((await execute()).isOk()).toBe(true);

    expect(histories.findByIndex).toHaveBeenCalledWith(EEconomicIndex.CDI);
    expect(simulation.calculation.status).toBe(
      ESimulationCalculationStatus.CALCULATED,
    );
  });

  it('outdates a result when values that contradict its forecast are published while it is read', async () => {
    const market = (valuesRevision: number) =>
      IndexForecast.reconstitute({
        id: 'market-cdi',
        ownerId: null,
        index: EEconomicIndex.CDI,
        name: 'Do mercado',
        steps: [],
        survey: null,
        revision: valuesRevision,
        valuesRevision,
        valuesRevisionPublishedThrough: CalendarDate.of('2026-10-31'),
        deletedAt: null,
      });
    const { simulation, offers, histories, forecasts, execute } =
      setup('market-cdi');
    const offer = cdiOffer();
    offers.findById.mockResolvedValue(Result.ok(offer));
    let stored = { history: publishedIndexHistory(), forecast: market(1) };
    // The publication is committed between the two reads, whichever comes first.
    const readThenPublish = <T>(value: T) => {
      stored = {
        history: publishedIndexHistory({ startDate: '2025-12-01' }),
        forecast: market(2),
      };
      return Promise.resolve(Result.ok(value));
    };
    forecasts.findById.mockImplementation(() =>
      readThenPublish(stored.forecast),
    );
    histories.findByIndex.mockImplementation(() =>
      readThenPublish(stored.history),
    );

    expect((await execute()).isOk()).toBe(true);

    expect(simulation.result?.inputFingerprint.toString()).toBe(
      recordedFrom(simulation, { offer, forecast: market(1) }),
    );
    expect(
      SimulationCalculationService.isCurrent(simulation, {
        offer,
        terms: offer.terms,
        indexValues: stored,
      }),
    ).toBe(false);
  });

  it('records an uncovered period as invalid without retrying', async () => {
    const forecast = marketForecast();
    const { simulation, simulations, offers, histories, forecasts, execute } =
      setup(forecast.id);
    offers.findById.mockResolvedValue(Result.ok(cdiOffer()));
    forecasts.findById.mockResolvedValue(Result.ok(forecast));
    histories.findByIndex.mockResolvedValue(
      Result.ok(publishedIndexHistory({ startDate: '2026-01-05' })),
    );

    expect((await execute()).isOk()).toBe(true);

    expect(simulation.calculation.status).toBe(
      ESimulationCalculationStatus.INVALID,
    );
    expect(simulation.calculation.reason?.code).toBe(
      EAppErrorCode.INVESTMENT_INDEX_VALUES_MISSING,
    );
    expect(simulation.calculation.inputFingerprint?.toString()).toBe(
      recordedFrom(simulation, { offer: cdiOffer(), forecast }),
    );
    expect(simulations.save).toHaveBeenCalledWith(simulation);
  });

  it.each([
    [
      'offer',
      null,
      (deps: ReturnType<typeof setup>) =>
        deps.offers.findById.mockResolvedValue(
          Result.err(new OfferNotFoundError('offer-id')),
        ),
      EAppErrorCode.OFFER_NOT_FOUND,
    ],
    [
      'forecast',
      'forecast-id',
      (deps: ReturnType<typeof setup>) =>
        deps.forecasts.findById.mockResolvedValue(
          Result.err(new IndexForecastNotFoundError('forecast-id')),
        ),
      EAppErrorCode.INDEX_FORECAST_NOT_FOUND,
    ],
  ])(
    'records a deleted %s as invalid',
    async (_, forecastId, arrange, code) => {
      const deps = setup(forecastId);
      arrange(deps);

      expect((await deps.execute()).isOk()).toBe(true);

      expect(deps.simulation.calculation.status).toBe(
        ESimulationCalculationStatus.INVALID,
      );
      expect(deps.simulation.calculation.reason?.code).toBe(code);
      expect(deps.simulation.calculation.inputFingerprint?.toString()).toBe(
        recordedFrom(deps.simulation, {}),
      );
    },
  );

  it.each([
    ['a replayed message', () => undefined],
    [
      'a renamed offer',
      (deps: ReturnType<typeof setup>) =>
        deps.offer.markPersisted().edit({
          actorId: deps.offer.ownerId,
          name: 'Renomeada',
          occurredAt: NOW,
        }),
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
    offer.markPersisted().edit({
      actorId: offer.ownerId,
      terms: { maturityDate: offer.maturityDate.addDays(-1) },
      occurredAt: NOW,
    });

    expect((await execute()).isOk()).toBe(true);

    expect(simulations.save).toHaveBeenCalledTimes(2);
    expect(offer.termsRevision).toBe(2);
    expect(simulation.calculation.inputFingerprint?.toString()).toBe(
      recordedFrom(simulation, { offer }),
    );
  });

  it('skips an invalid outcome recorded for the current inputs', async () => {
    const forecast = marketForecast();
    const deps = setup(forecast.id);
    deps.offers.findById.mockResolvedValue(Result.ok(cdiOffer()));
    deps.forecasts.findById.mockResolvedValue(Result.ok(forecast));
    deps.histories.findByIndex.mockResolvedValue(
      Result.ok(publishedIndexHistory({ startDate: '2026-01-05' })),
    );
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
