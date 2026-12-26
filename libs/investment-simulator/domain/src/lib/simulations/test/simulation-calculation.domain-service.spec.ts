import {
  CalendarDate,
  DomainError,
  EAppErrorCode,
  Money,
} from '@investflow/shared-domain';
import { EEconomicIndex } from '../../index-histories/economic-index.enum';
import {
  fixedRate,
  percentageOf,
} from '../../offers/terms/remuneration/test/remuneration-fixture';
import { Offer } from '../../offers/offer.aggregate';
import { ETitleType } from '../../offers/title-type.enum';
import { InvestmentInputs } from '../investment-inputs.vo';
import {
  type SimulationCalculationPremises,
  SimulationCalculationService,
} from '../simulation-calculation.domain-service';
import { SimulationResult } from '../simulation-result.vo';
import { Simulation } from '../simulation.aggregate';
import {
  CALCULATED_AT,
  calculationService,
  cause,
  cdiIndexHistory,
  cdiForecast,
  investment,
  offer,
} from './simulation-fixture';

// A business day before the first published value of the fixture.
const UNCOVERED_INVESTMENT_DATE = '2025-12-31';

function simulation(chosen: Offer, inputs: InvestmentInputs): Simulation {
  return Simulation.create({
    ownerId: 'owner-id',
    termsSource: { offerId: chosen.id, ownTerms: null, basedOnOfferId: null },
    investment: inputs,
    cause: cause(),
    occurredAt: CALCULATED_AT,
  });
}

function calculate({
  offer: chosen,
  inputs = investment(),
  indexValues = null,
}: {
  readonly offer: Offer;
  readonly inputs?: InvestmentInputs;
  readonly indexValues?: SimulationCalculationPremises['indexValues'];
}) {
  return calculationService.calculate({
    simulation: simulation(chosen, inputs),
    premises: { offer: chosen, terms: chosen.terms, indexValues },
    calculatedAt: CALCULATED_AT,
  });
}

describe('SimulationCalculationService', () => {
  describe('validate', () => {
    it('accepts a calculable scenario', () => {
      expect(
        calculationService
          .validate(investment(), {
            offer: offer(),
            terms: offer().terms,
            indexValues: null,
          })
          .isOk(),
      ).toBe(true);
    });

    it('rejects scenario and calculator rules', () => {
      expect(
        calculationService.validate(investment({ principal: Money.of('0') }), {
          offer: offer(),
          terms: offer().terms,
          indexValues: null,
        }).error.code,
      ).toBe(EAppErrorCode.INVESTMENT_PRINCIPAL_INVALID);
      expect(
        calculationService.validate(
          investment({ investmentDate: '2026-01-03' }),
          { offer: offer(), terms: offer().terms, indexValues: null },
        ).error.code,
      ).toBe(EAppErrorCode.INVESTMENT_DATE_NOT_BUSINESS_DAY);
      expect(
        calculationService.validate(investment(), {
          offer: offer(percentageOf(EEconomicIndex.CDI)),
          terms: offer(percentageOf(EEconomicIndex.CDI)).terms,
          indexValues: null,
        }).error.code,
      ).toBe(EAppErrorCode.INVESTMENT_INDEX_FORECAST_REQUIRED);
    });

    it('does not check that every date has a value', () => {
      const forecast = cdiForecast();

      expect(
        calculationService
          .validate(
            investment({
              forecastId: forecast.id,
              investmentDate: UNCOVERED_INVESTMENT_DATE,
            }),
            {
              offer: offer(percentageOf(EEconomicIndex.CDI)),
              terms: offer(percentageOf(EEconomicIndex.CDI)).terms,
              indexValues: { history: cdiIndexHistory(), forecast },
            },
          )
          .isOk(),
      ).toBe(true);
    });
  });

  describe('calculate', () => {
    it('returns the result of the premises with their revisions', () => {
      const forecast = cdiForecast();
      const outcome = calculate({
        offer: offer(percentageOf(EEconomicIndex.CDI)),
        inputs: investment({ forecastId: forecast.id }),
        indexValues: { history: cdiIndexHistory(), forecast },
      });

      if (outcome.kind !== 'CALCULATED') throw new Error(outcome.kind);
      expect(outcome.simulationRevision).toBe(1);
      expect(
        outcome.result.inputFingerprint.equals(
          SimulationResult.inputFingerprintFor(
            {
              revision: 1,
              investmentDate: CalendarDate.of('2026-01-02'),
              forecastId: forecast.id,
            },
            {
              titleType: ETitleType.CDB,
              offer: { termsRevision: 1 },
              forecast,
            },
          ),
        ),
      ).toBe(true);
      expect(outcome.result.calculatedAt).toBe(CALCULATED_AT);
      expect(outcome.result.projection.term.maturityDate.toIsoString()).toBe(
        '2026-01-06',
      );
    });

    it('returns a broken rule as an invalid outcome', () => {
      const outcome = calculate({
        offer: offer(percentageOf(EEconomicIndex.CDI)),
      });

      if (outcome.kind !== 'INVALID') throw new Error(outcome.kind);
      expect(outcome.simulationRevision).toBe(1);
      expect(outcome.reason.code).toBe(
        EAppErrorCode.INVESTMENT_INDEX_FORECAST_REQUIRED,
      );
      expect(
        outcome.inputFingerprint.equals(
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
    });

    it('returns dates without a value as an invalid outcome', () => {
      const forecast = cdiForecast();

      const outcome = calculate({
        offer: offer(percentageOf(EEconomicIndex.CDI)),
        inputs: investment({
          forecastId: forecast.id,
          investmentDate: UNCOVERED_INVESTMENT_DATE,
        }),
        indexValues: { history: cdiIndexHistory(), forecast },
      });

      expect(outcome.kind === 'INVALID' && outcome.reason.code).toBe(
        EAppErrorCode.INVESTMENT_INDEX_VALUES_MISSING,
      );
    });

    it('reads the published values, then the forecast', () => {
      const forecast = cdiForecast();
      const outcome = calculate({
        offer: offer(percentageOf(EEconomicIndex.CDI)),
        inputs: investment({ forecastId: forecast.id }),
        indexValues: { history: cdiIndexHistory('2026-01-02'), forecast },
      });

      if (outcome.kind !== 'CALCULATED') throw new Error(outcome.kind);
      // One day at the published 0.05% a year, and one at the expected 50%.
      expect(
        outcome.result.projection.gross.rateOfReturn.forPeriod.toFixed(10),
      ).toBe('0.0016122705');
    });

    it('refuses a forecast of another index', () => {
      const forecast = cdiForecast();

      const outcome = calculate({
        offer: offer(percentageOf(EEconomicIndex.SELIC)),
        inputs: investment({ forecastId: forecast.id }),
        indexValues: { history: cdiIndexHistory(), forecast },
      });

      expect(outcome.kind === 'INVALID' && outcome.reason.code).toBe(
        EAppErrorCode.INVESTMENT_INDEX_FORECAST_INCOMPATIBLE,
      );
    });

    it('refuses a forecast other than the referenced one', () => {
      expect(() =>
        calculate({
          offer: offer(percentageOf(EEconomicIndex.CDI)),
          inputs: investment({ forecastId: 'other-forecast' }),
          indexValues: { history: cdiIndexHistory(), forecast: cdiForecast() },
        }),
      ).toThrow(DomainError);
    });
  });

  describe('isCurrent', () => {
    it('is not current while waiting for an outcome', () => {
      const chosen = offer();

      expect(
        SimulationCalculationService.isCurrent(
          simulation(chosen, investment()),
          { offer: chosen, terms: chosen.terms, indexValues: null },
        ),
      ).toBe(false);
    });

    it.each(['CALCULATED', 'INVALID'])(
      'is current once a %s outcome is recorded for the premises',
      (kind) => {
        const chosen = offer(
          kind === 'CALCULATED'
            ? fixedRate()
            : percentageOf(EEconomicIndex.CDI),
        );
        const recorded = simulation(chosen, investment());
        recorded.recordCalculation(
          calculationService.calculate({
            simulation: recorded,
            premises: { offer: chosen, terms: chosen.terms, indexValues: null },
            calculatedAt: CALCULATED_AT,
          }),
          CALCULATED_AT,
        );

        expect(
          SimulationCalculationService.isCurrent(recorded, {
            offer: chosen,
            terms: chosen.terms,
            indexValues: null,
          }),
        ).toBe(true);
      },
    );

    it('is not current after the offer terms changed', () => {
      const chosen = offer();
      const recorded = simulation(chosen, investment());
      recorded.recordCalculation(
        calculationService.calculate({
          simulation: recorded,
          premises: { offer: chosen, terms: chosen.terms, indexValues: null },
          calculatedAt: CALCULATED_AT,
        }),
        CALCULATED_AT,
      );

      chosen.markPersisted();
      chosen.edit({
        actorId: chosen.ownerId,
        terms: { maturityDate: CalendarDate.of('2026-01-07') },
        occurredAt: CALCULATED_AT,
      });

      expect(chosen.termsRevision).toBe(2);
      expect(
        SimulationCalculationService.isCurrent(recorded, {
          offer: chosen,
          terms: chosen.terms,
          indexValues: null,
        }),
      ).toBe(false);
    });

    it('treats missing premises as current only for the outcome recorded for them', () => {
      const chosen = offer();
      const recorded = simulation(chosen, investment());
      recorded.recordCalculation(
        calculationService.calculate({
          simulation: recorded,
          premises: { offer: chosen, terms: chosen.terms, indexValues: null },
          calculatedAt: CALCULATED_AT,
        }),
        CALCULATED_AT,
      );
      expect(SimulationCalculationService.isCurrent(recorded, null)).toBe(
        false,
      );

      recorded.recordCalculation(
        {
          kind: 'INVALID',
          simulationRevision: recorded.revision,
          inputFingerprint: SimulationCalculationService.inputFingerprintOf(
            recorded,
            null,
          ),
          reason: new DomainError('Sem oferta.', {
            code: EAppErrorCode.OFFER_NOT_FOUND,
            kind: 'not-found',
          }),
        },
        CALCULATED_AT,
      );
      expect(SimulationCalculationService.isCurrent(recorded, null)).toBe(true);
    });
  });
});
