import type { Mocked } from 'vitest';
import {
  EEconomicIndex,
  ESimulationCalculationCauseKind,
  ESimulationCalculationStatus,
  InvestmentCalculator,
  SimulationCalculationService,
  Simulation,
} from '@investflow/investment-simulator-domain';
import { Clock } from '@investflow/shared-application';
import {
  EAppErrorCode,
  Money,
  Result,
  UtcInstant,
} from '@investflow/shared-domain';
import { IndexHistoryRepository } from '../../index-histories/index-history.repository';
import { OfferNotFoundError } from '../../offers/offer-not-found.error';
import { OfferRepository } from '../../offers/offer.repository';
import { IndexForecastRepository } from '../../index-forecasts/index-forecast.repository';
import { IndexForecastNotFoundError } from '../../index-forecasts/index-forecast-not-found.error';
import {
  indexForecast,
  marketForecast,
} from '../../index-forecasts/shared/index-forecast-fixture';
import { SimulationRepository } from '../simulation.repository';
import { CreateSimulationCommandInput } from '../shared/simulation-command-input.type';
import {
  catalogOffer,
  publishedIndexHistory,
  cdiOffer,
  investmentRequest,
  OWNER_ID,
  ownTermsRequest,
} from '../shared/simulation-fixture';
import { SimulationPremisesService } from '../shared/simulation-premises.service';
import { CreateSimulationCommand } from './create-simulation.command';
import { CreateSimulationUseCase } from './create-simulation.use-case';

const NOW = UtcInstant.ofIso('2026-10-10T12:00:00Z');

function setup() {
  const offer = catalogOffer();
  const simulations = {
    findOwned: vi.fn(),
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
    findMarketForecast: vi.fn(),
  } as unknown as Mocked<IndexForecastRepository>;
  const clock = { now: () => NOW } as unknown as Clock;
  const useCase = new CreateSimulationUseCase(
    simulations,
    new SimulationPremisesService(offers, histories, forecasts),
    new SimulationCalculationService(new InvestmentCalculator()),
    clock,
  );
  return { offer, simulations, offers, histories, forecasts, useCase };
}

function command(overrides: Partial<CreateSimulationCommandInput> = {}) {
  return CreateSimulationCommand.fromRequest(OWNER_ID, {
    offerId: 'offer-id',
    investment: investmentRequest(),
    ...overrides,
  });
}

describe('CreateSimulationCommand', () => {
  it('converts the request into an offer id and an investment', () => {
    const created = command({
      investment: investmentRequest({ forecastId: 'forecast-id' }),
    });

    expect(created.termsSource.value.offerId).toBe('offer-id');
    expect(created.investment.principal.equals(Money.of('1000'))).toBe(true);
    expect(created.investment.forecastId).toBe('forecast-id');
  });
});

describe('CreateSimulationUseCase', () => {
  it('saves a simulation of a visible offer waiting for its calculation', async () => {
    const { offer, simulations, offers, useCase } = setup();

    const result = await useCase.execute(command({ offerId: offer.id }));

    const simulation = simulations.save.mock.calls[0][0] as Simulation;
    expect(offers.findById).toHaveBeenCalledWith(offer.id);
    expect(simulation.ownerId).toBe(OWNER_ID);
    expect(simulation.offerId).toBe(offer.id);
    expect(simulation.result).toBeNull();
    expect(simulation.calculation.status).toBe(
      ESimulationCalculationStatus.PENDING,
    );
    expect(simulation.calculation.cause).toEqual({
      kind: ESimulationCalculationCauseKind.CREATED,
      actorId: OWNER_ID,
    });
    expect(simulation.calculation.changedAt).toBe(NOW);
    expect(
      simulation.getDomainEvents().map((event) => event.eventType),
    ).toEqual(['SimulationCreated']);
    expect(result.value).toEqual({ simulationId: simulation.id });
  });

  it('stores own terms without creating or loading an offer', async () => {
    const { offers, simulations, useCase } = setup();
    const command = CreateSimulationCommand.fromRequest(OWNER_ID, {
      ownTerms: ownTermsRequest,
      investment: investmentRequest(),
    });
    const result = await useCase.execute(command);

    expect(result.isOk()).toBe(true);
    const [simulation] = simulations.save.mock.calls[0];
    expect(simulation.offerId).toBeNull();
    expect(simulation.ownTerms?.maturityDate.toIsoString()).toBe(
      ownTermsRequest.maturityDate,
    );
    expect(offers.findById).not.toHaveBeenCalled();
  });

  it('refuses a missing base offer for new own terms', async () => {
    const { offers, simulations, useCase } = setup();
    offers.findById.mockResolvedValue(
      Result.err(new OfferNotFoundError('missing')),
    );
    const result = await useCase.execute(
      CreateSimulationCommand.fromRequest(OWNER_ID, {
        ownTerms: ownTermsRequest,
        basedOnOfferId: 'missing',
        investment: investmentRequest(),
      }),
    );

    expect(result.error.code).toBe(EAppErrorCode.OFFER_NOT_FOUND);
    expect(simulations.save).not.toHaveBeenCalled();
  });

  it('rests on the forecast of the market when an indexed offer comes without one', async () => {
    const { histories, offers, simulations, forecasts, useCase } = setup();
    const market = marketForecast();
    offers.findById.mockResolvedValue(Result.ok(cdiOffer()));
    histories.findByIndex.mockResolvedValue(Result.ok(publishedIndexHistory()));
    forecasts.findMarketForecast.mockResolvedValue(Result.ok(market));

    const result = await useCase.execute(command());

    expect(result.isOk()).toBe(true);
    expect(forecasts.findMarketForecast).toHaveBeenCalledWith(
      EEconomicIndex.CDI,
    );
    const { investment } = simulations.save.mock.calls[0][0] as Simulation;
    expect(investment.forecastId).toBe(market.id);
  });

  it.each([
    ["the user's own forecast", indexForecast(OWNER_ID)],
    ["the market's", marketForecast()],
  ])('rests on %s when chosen', async (_, forecast) => {
    const { histories, offers, simulations, forecasts, useCase } = setup();
    offers.findById.mockResolvedValue(Result.ok(cdiOffer()));
    histories.findByIndex.mockResolvedValue(Result.ok(publishedIndexHistory()));
    forecasts.findById.mockResolvedValue(Result.ok(forecast));

    await useCase.execute(
      command({ investment: investmentRequest({ forecastId: forecast.id }) }),
    );

    const { investment } = simulations.save.mock.calls[0][0] as Simulation;
    expect(investment.forecastId).toBe(forecast.id);
  });

  it.each([
    [
      'a missing forecast',
      Result.err(new IndexForecastNotFoundError('forecast-id')),
      EAppErrorCode.INDEX_FORECAST_NOT_FOUND,
    ],
    [
      "another user's forecast",
      Result.ok(indexForecast('another-owner')),
      EAppErrorCode.INDEX_FORECAST_NOT_FOUND,
    ],
    [
      'a forecast of another index',
      Result.ok(indexForecast(OWNER_ID, EEconomicIndex.SELIC)),
      EAppErrorCode.INVESTMENT_INDEX_FORECAST_INCOMPATIBLE,
    ],
  ])('refuses %s', async (_, found, code) => {
    const { histories, offers, simulations, forecasts, useCase } = setup();
    offers.findById.mockResolvedValue(Result.ok(cdiOffer()));
    histories.findByIndex.mockResolvedValue(
      Result.ok(
        publishedIndexHistory({
          index: found.isOk() ? found.value.index : EEconomicIndex.CDI,
        }),
      ),
    );
    forecasts.findById.mockResolvedValue(found);

    const result = await useCase.execute(
      command({
        investment: investmentRequest({ forecastId: 'forecast-id' }),
      }),
    );

    expect(result.error.code).toBe(code);
    expect(simulations.save).not.toHaveBeenCalled();
  });

  it('saves nothing when validation rejects it', async () => {
    const { simulations, useCase } = setup();

    const result = await useCase.execute(
      command({
        investment: investmentRequest({ investmentDate: '2026-01-03' }),
      }),
    );

    expect(result.error.code).toBe(
      EAppErrorCode.INVESTMENT_DATE_NOT_BUSINESS_DAY,
    );
    expect(simulations.save).not.toHaveBeenCalled();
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
      "another user's offer",
      (deps: ReturnType<typeof setup>) =>
        deps.offers.findById.mockResolvedValue(
          Result.ok(catalogOffer('another-owner')),
        ),
      EAppErrorCode.OFFER_NOT_FOUND,
    ],
  ])('stops when the %s is missing', async (_, arrange, code) => {
    const deps = setup();
    arrange(deps);

    const result = await deps.useCase.execute(command());

    expect(result.error.code).toBe(code);
    expect(deps.simulations.save).not.toHaveBeenCalled();
  });
});
