import type { Mocked } from 'vitest';
import {
  ESimulationCalculationCauseKind,
  ESimulationCalculationStatus,
  InvestmentCalculator,
  SimulationCalculationService,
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
import { SimulationNotFoundError } from '../simulation-not-found.error';
import { IndexForecastRepository } from '../../index-forecasts/index-forecast.repository';
import { SimulationRepository } from '../simulation.repository';
import { EditSimulationCommandInput } from '../shared/simulation-command-input.type';
import {
  catalogOffer,
  investmentRequest,
  ownedSimulation,
  OWNER_ID,
  ownTermsRequest,
} from '../shared/simulation-fixture';
import { SimulationPremisesService } from '../shared/simulation-premises.service';
import { EditSimulationCommand } from './edit-simulation.command';
import { EditSimulationUseCase } from './edit-simulation.use-case';

const NOW = UtcInstant.ofIso('2026-10-10T12:00:00Z');

function setup() {
  const offer = catalogOffer();
  const simulation = ownedSimulation({ offerId: offer.id });
  const simulations = {
    findOwned: vi.fn().mockResolvedValue(Result.ok(simulation)),
    save: vi.fn().mockResolvedValue(Result.ok(undefined)),
  } as unknown as Mocked<SimulationRepository>;
  const offers = {
    findById: vi.fn().mockResolvedValue(Result.ok(offer)),
  } as unknown as Mocked<OfferRepository>;
  const histories = {} as IndexHistoryRepository;
  const forecasts = {} as IndexForecastRepository;
  const clock = { now: () => NOW } as unknown as Clock;
  const useCase = new EditSimulationUseCase(
    simulations,
    new SimulationPremisesService(offers, histories, forecasts),
    new SimulationCalculationService(new InvestmentCalculator()),
    clock,
  );
  return { offer, simulation, simulations, offers, useCase };
}

function command(
  offerId: string,
  overrides: Partial<EditSimulationCommandInput> = {},
) {
  return EditSimulationCommand.fromRequest(
    OWNER_ID,
    { simulationId: 'simulation-id' },
    {
      revision: 1,
      offerId,
      investment: investmentRequest(),
      ...overrides,
    },
  );
}

describe('EditSimulationUseCase', () => {
  it('queues a calculation even when nothing changed', async () => {
    const { offer, simulation, simulations, useCase } = setup();

    const result = await useCase.execute(command(offer.id));

    expect(result.value).toEqual({ revision: 1 });
    expect(simulations.findOwned).toHaveBeenCalledWith(
      'simulation-id',
      OWNER_ID,
    );
    expect(simulations.save).toHaveBeenCalledWith(simulation);
    expect(simulation.calculation.status).toBe(
      ESimulationCalculationStatus.PENDING,
    );
    expect(simulation.calculation.cause).toEqual({
      kind: ESimulationCalculationCauseKind.SIMULATION_EDITED,
      actorId: OWNER_ID,
    });
    expect(simulation.calculation.changedAt).toBe(NOW);
    expect(
      simulation.getDomainEvents().map(({ eventType }) => eventType),
    ).toEqual(['SimulationEdited']);
  });

  it('applies a new investment', async () => {
    const { offer, simulation, useCase } = setup();

    await useCase.execute(
      command(offer.id, {
        investment: investmentRequest({ principal: '2500' }),
      }),
    );

    expect(simulation.revision).toBe(2);
    expect(simulation.calculation.simulationRevision).toBe(2);
    expect(simulation.investment.principal.equals(Money.of('2500'))).toBe(true);
  });

  it('switches to another visible offer', async () => {
    const { offers, simulation, useCase } = setup();
    const other = catalogOffer(OWNER_ID);
    offers.findById.mockResolvedValue(Result.ok(other));

    const result = await useCase.execute(command(other.id));

    expect(result.isOk()).toBe(true);
    expect(offers.findById).toHaveBeenCalledWith(other.id);
    expect(simulation.offerId).toBe(other.id);
  });

  it('converts a deleted followed offer into own terms and keeps it as the base', async () => {
    const { offer, offers, simulation, simulations, useCase } = setup();
    offers.findById.mockResolvedValue(
      Result.err(new OfferNotFoundError(offer.id)),
    );
    const ownTerms = {
      ownTerms: ownTermsRequest,
      basedOnOfferId: offer.id,
      investment: investmentRequest(),
    };

    const first = await useCase.execute(
      EditSimulationCommand.fromRequest(
        OWNER_ID,
        { simulationId: simulation.id },
        { ...ownTerms, revision: simulation.revision },
      ),
    );
    expect(first.isOk()).toBe(true);
    expect(simulation.offerId).toBeNull();
    expect(simulation.basedOnOfferId).toBe(offer.id);
    simulation.markPersisted();

    const second = await useCase.execute(
      EditSimulationCommand.fromRequest(
        OWNER_ID,
        { simulationId: simulation.id },
        {
          ...ownTerms,
          revision: simulation.revision,
          ownTerms: { ...ownTermsRequest, issuerName: 'Outro banco' },
        },
      ),
    );
    expect(second.isOk()).toBe(true);
    expect(simulation.basedOnOfferId).toBe(offer.id);
    expect(simulation.ownTerms?.issuerName).toBe('Outro banco');
    expect(offers.findById).not.toHaveBeenCalled();
    expect(simulations.save).toHaveBeenCalledTimes(2);
  });

  it('reports a stale revision without saving', async () => {
    const { offer, simulations, useCase } = setup();

    const result = await useCase.execute(command(offer.id, { revision: 3 }));

    expect(result.error.code).toBe(EAppErrorCode.SIMULATION_REVISION_CONFLICT);
    expect(simulations.save).not.toHaveBeenCalled();
  });

  it('keeps the existing terms and investment when a proposed save is refused', async () => {
    const { offer, simulation, simulations, useCase } = setup();
    const previousInvestment = simulation.investment;
    const result = await useCase.execute(
      EditSimulationCommand.fromRequest(
        OWNER_ID,
        { simulationId: simulation.id },
        {
          revision: simulation.revision,
          ownTerms: ownTermsRequest,
          basedOnOfferId: offer.id,
          investment: investmentRequest({ investmentDate: '2026-01-03' }),
        },
      ),
    );

    expect(result.error.code).toBe(
      EAppErrorCode.INVESTMENT_DATE_NOT_BUSINESS_DAY,
    );
    expect(simulation.revision).toBe(1);
    expect(simulation.offerId).toBe(offer.id);
    expect(simulation.ownTerms).toBeNull();
    expect(simulation.investment).toBe(previousInvestment);
    expect(simulation.getDomainEvents()).toHaveLength(0);
    expect(simulations.save).not.toHaveBeenCalled();
  });

  it.each([
    [
      'simulation',
      (deps: ReturnType<typeof setup>) =>
        deps.simulations.findOwned.mockResolvedValue(
          Result.err(new SimulationNotFoundError('simulation-id')),
        ),
      EAppErrorCode.SIMULATION_NOT_FOUND,
    ],
    [
      'offer',
      (deps: ReturnType<typeof setup>) =>
        deps.offers.findById.mockResolvedValue(
          Result.err(new OfferNotFoundError('offer-id')),
        ),
      EAppErrorCode.OFFER_NOT_FOUND,
    ],
  ])('stops when the %s is missing', async (_, arrange, code) => {
    const deps = setup();
    arrange(deps);

    const result = await deps.useCase.execute(command(deps.offer.id));

    expect(result.error.code).toBe(code);
    expect(deps.simulations.save).not.toHaveBeenCalled();
  });
});
