import {
  EAppErrorCode,
  Money,
  UtcInstant,
  CalendarDate,
} from '@investflow/shared-domain';
import { InvestmentCalculationError } from '../../calculations/investment-calculation.error';
import { Offer } from '../../offers/offer.aggregate';
import { ETitleType } from '../../offers/title-type.enum';
import { InvestmentInputs } from '../investment-inputs.vo';
import {
  ESimulationCalculationCauseKind,
  ESimulationCalculationStatus,
  SimulationCalculation,
  SimulationCalculationOutcome,
} from '../simulation-calculation.vo';
import { SimulationResult } from '../simulation-result.vo';
import { Simulation } from '../simulation.aggregate';
import { SimulationCreated } from '../simulation.events';
import {
  CALCULATED_AT,
  calculationService,
  cause,
  investment,
  offer,
} from './simulation-fixture';

const LATER = UtcInstant.ofIso('2026-10-11T12:00:00Z');
const EDITED = cause(ESimulationCalculationCauseKind.SIMULATION_EDITED);

function create(
  options: { offer?: Offer; investment?: InvestmentInputs } = {},
) {
  const simulation = Simulation.create({
    ownerId: 'owner-id',
    termsSource: {
      offerId: (options.offer ?? offer()).id,
      ownTerms: null,
      basedOnOfferId: null,
    },
    investment: options.investment ?? investment(),
    cause: cause(),
    occurredAt: CALCULATED_AT,
  });
  simulation.markPersisted();
  return simulation;
}

function calculated(simulation: Simulation, chosen: Offer = offer()) {
  return calculationService.calculate({
    simulation,
    premises: { offer: chosen, terms: chosen.terms, indexValues: null },
    calculatedAt: LATER,
  });
}

function invalid(simulationRevision: number): SimulationCalculationOutcome {
  return {
    kind: 'INVALID',
    simulationRevision,
    inputFingerprint: SimulationResult.inputFingerprintFor(
      {
        revision: simulationRevision,
        investmentDate: CalendarDate.of('2026-01-02'),
        forecastId: null,
      },
      {
        titleType: ETitleType.CDB,
        offer: { termsRevision: 1 },
        forecast: null,
      },
    ),
    reason: new InvestmentCalculationError(
      EAppErrorCode.INVESTMENT_INDEX_VALUES_MISSING,
      'Sem cobertura.',
      { missing: [] },
    ),
  };
}

describe('Simulation', () => {
  it('is created at revision 1 waiting for its calculation', () => {
    const chosen = offer();

    const simulation = Simulation.create({
      ownerId: 'owner-id',
      termsSource: { offerId: chosen.id, ownTerms: null, basedOnOfferId: null },
      investment: investment(),
      cause: cause(),
      occurredAt: CALCULATED_AT,
    });

    expect(simulation.ownerId).toBe('owner-id');
    expect(simulation.offerId).toBe(chosen.id);
    expect(simulation.revision).toBe(1);
    expect(simulation.result).toBeNull();
    expect(simulation.calculation.status).toBe(
      ESimulationCalculationStatus.PENDING,
    );
    expect(simulation.calculation.cause).toEqual(cause());
    expect(simulation.calculation.changedAt).toBe(CALCULATED_AT);
    expect(simulation.calculation.simulationRevision).toBe(1);
    const events = simulation.getDomainEvents();
    expect(events).toHaveLength(1);
    expect(events[0]).toBeInstanceOf(SimulationCreated);
    expect(events[0].aggregateId).toBe(simulation.id);
  });

  it('increments its revision and queues a calculation when edited', () => {
    const simulation = create();
    const other = offer();

    simulation.edit({
      termsSource: { offerId: other.id, ownTerms: null, basedOnOfferId: null },
      investment: investment(),
      cause: EDITED,
      occurredAt: LATER,
    });

    expect(simulation.offerId).toBe(other.id);
    expect(simulation.revision).toBe(2);
    expect(simulation.calculation.status).toBe(
      ESimulationCalculationStatus.PENDING,
    );
    expect(simulation.calculation.cause).toEqual(EDITED);
    expect(simulation.calculation.simulationRevision).toBe(2);
    expect(
      simulation.getDomainEvents().map(({ eventType }) => eventType),
    ).toEqual(['SimulationEdited']);
  });

  it('queues a calculation without a new revision when nothing changed', () => {
    const chosen = offer();
    const simulation = create({ offer: chosen });
    simulation.recordCalculation(calculated(simulation, chosen), LATER);

    simulation.edit({
      termsSource: { offerId: chosen.id, ownTerms: null, basedOnOfferId: null },
      investment: investment(),
      cause: EDITED,
      occurredAt: LATER,
    });

    expect(simulation.revision).toBe(1);
    expect(simulation.calculation.status).toBe(
      ESimulationCalculationStatus.PENDING,
    );
    expect(
      simulation.getDomainEvents().map(({ eventType }) => eventType),
    ).toEqual(['SimulationEdited']);
  });

  it('queues a calculation on request', () => {
    const simulation = create();
    const retry = cause(ESimulationCalculationCauseKind.RETRY_REQUESTED);

    simulation.markCalculationFailed(LATER);
    simulation.requestCalculation(retry, LATER);

    expect(simulation.calculation.status).toBe(
      ESimulationCalculationStatus.PENDING,
    );
    expect(simulation.calculation.cause).toEqual(retry);
    expect(
      simulation.getDomainEvents().map(({ eventType }) => eventType),
    ).toEqual(['SimulationCalculationRequested']);
  });

  it('records a calculated outcome and keeps its cause', () => {
    const simulation = create();
    const outcome = calculated(simulation);

    expect(simulation.recordCalculation(outcome, LATER).isOk()).toBe(true);

    expect(simulation.calculation.status).toBe(
      ESimulationCalculationStatus.CALCULATED,
    );
    expect(simulation.calculation.cause).toEqual(cause());
    expect(simulation.calculation.changedAt).toBe(LATER);
    expect(simulation.calculation.simulationRevision).toBe(1);
    expect(
      simulation.calculation.inputFingerprint?.equals(
        SimulationResult.inputFingerprintFor(
          {
            revision: 1,
            investmentDate: CalendarDate.of('2026-01-02'),
            forecastId: null,
          },
          {
            titleType: ETitleType.CDB,
            offer: { termsRevision: 1 },
            forecast: null,
          },
        ),
      ),
    ).toBe(true);
    expect(outcome.kind === 'CALCULATED' && simulation.result).toBe(
      outcome.kind === 'CALCULATED' && outcome.result,
    );
  });

  it('records a changed offer or forecast as the cause of an outcome nobody queued on the simulation', () => {
    const simulation = create();
    simulation.recordCalculation(calculated(simulation), LATER);

    // The fan-out after an offer or forecast change queues a calculation without
    // marking the simulation pending.
    simulation.recordCalculation(invalid(1), LATER);

    expect(simulation.calculation.cause).toEqual({
      kind: ESimulationCalculationCauseKind.PREMISES_CHANGED,
      actorId: null,
    });
  });

  it('keeps the last result when an outcome is invalid', () => {
    const simulation = create();
    simulation.recordCalculation(calculated(simulation), LATER);
    const before = simulation.result;

    simulation.recordCalculation(invalid(1), LATER);

    expect(simulation.calculation.status).toBe(
      ESimulationCalculationStatus.INVALID,
    );
    expect(simulation.calculation.reason).toEqual({
      code: EAppErrorCode.INVESTMENT_INDEX_VALUES_MISSING,
      metadata: { missing: [] },
    });
    expect(simulation.result).toBe(before);
  });

  it('refuses an outcome for another revision or once deleted', () => {
    const simulation = create();
    const outcome = calculated(simulation);
    simulation.edit({
      termsSource: simulation.termsSource,
      investment: investment({ principal: Money.of('2000') }),
      cause: EDITED,
      occurredAt: LATER,
    });

    expect(simulation.recordCalculation(outcome, LATER).error.code).toBe(
      EAppErrorCode.SIMULATION_CALCULATION_STALE,
    );
    simulation.delete(LATER);
    expect(
      simulation.recordCalculation(invalid(simulation.revision), LATER).error
        .code,
    ).toBe(EAppErrorCode.SIMULATION_CALCULATION_STALE);
  });

  it('fails a pending calculation or one with an outcome', () => {
    const simulation = create();
    simulation.markCalculationFailed(LATER);
    expect(simulation.calculation.status).toBe(
      ESimulationCalculationStatus.FAILED,
    );
    expect(simulation.calculation.changedAt).toBe(LATER);

    const done = create();
    done.recordCalculation(calculated(done), CALCULATED_AT);
    done.markCalculationFailed(LATER);
    expect(done.calculation.status).toBe(ESimulationCalculationStatus.FAILED);
    expect(done.calculation.cause).toEqual(cause());
    expect(done.calculation.inputFingerprint).toBeNull();
    expect(done.result).not.toBeNull();
  });

  it('gives all changes before a save one revision, and a new one after it', () => {
    const fresh = Simulation.create({
      ownerId: 'owner-id',
      termsSource: {
        offerId: offer().id,
        ownTerms: null,
        basedOnOfferId: null,
      },
      investment: investment(),
      cause: cause(),
      occurredAt: CALCULATED_AT,
    });
    fresh.edit({
      termsSource: {
        offerId: offer().id,
        ownTerms: null,
        basedOnOfferId: null,
      },
      investment: investment(),
      cause: EDITED,
      occurredAt: LATER,
    });
    expect(fresh.revision).toBe(1);
    expect(fresh.calculation.simulationRevision).toBe(1);

    const simulation = create();
    simulation.edit({
      termsSource: {
        offerId: offer().id,
        ownTerms: null,
        basedOnOfferId: null,
      },
      investment: investment(),
      cause: EDITED,
      occurredAt: LATER,
    });
    simulation.edit({
      termsSource: simulation.termsSource,
      investment: investment({ principal: Money.of('2000') }),
      cause: EDITED,
      occurredAt: LATER,
    });
    expect(simulation.revision).toBe(2);
    expect(simulation.calculation.simulationRevision).toBe(2);

    simulation.markPersisted().delete(LATER);
    expect(simulation.revision).toBe(3);
  });

  it('reports a stale revision as a conflict', () => {
    const simulation = create();

    expect(simulation.assertRevision(1).isOk()).toBe(true);
    expect(simulation.assertRevision(2).error.code).toBe(
      EAppErrorCode.SIMULATION_REVISION_CONFLICT,
    );
  });

  it('rejects edits and calculation requests once deleted', () => {
    const simulation = create();
    simulation.delete(CALCULATED_AT);

    expect(
      simulation.edit({
        termsSource: simulation.termsSource,
        investment: investment(),
        cause: EDITED,
        occurredAt: LATER,
      }).error.code,
    ).toBe(EAppErrorCode.SIMULATION_DELETED);
    expect(simulation.requestCalculation(EDITED, LATER).error.code).toBe(
      EAppErrorCode.SIMULATION_DELETED,
    );
  });

  it('soft deletes idempotently and keeps the first instant', () => {
    const simulation = create();

    simulation.delete(CALCULATED_AT);
    simulation.delete(LATER);

    expect(simulation.deletedAt).toBe(CALCULATED_AT);
    expect(simulation.revision).toBe(2);
  });

  it('reconstitutes its identity and state', () => {
    const calculation = SimulationCalculation.pending(cause(), 4, LATER);
    const simulation = Simulation.reconstitute({
      id: 'simulation-id',
      ownerId: 'owner-id',
      termsSource: {
        offerId: 'offer-id',
        ownTerms: null,
        basedOnOfferId: null,
      },
      investment: investment(),
      revision: 4,
      calculation,
      result: null,
      deletedAt: CALCULATED_AT,
    });

    expect(simulation.id).toBe('simulation-id');
    expect(simulation.revision).toBe(4);
    expect(simulation.calculation).toBe(calculation);
    expect(simulation.result).toBeNull();
    expect(simulation.deletedAt).toBe(CALCULATED_AT);
  });
});
