import {
  CalendarDate,
  DomainError,
  EAppErrorCode,
  Money,
} from '@investflow/shared-domain';
import { EEconomicIndex } from '../../curves/economic-index.enum';
import {
  fixedRate,
  percentageOf,
} from '../../offers/terms/remuneration/test/remuneration-fixture';
import { Curve } from '../../curves/curve.aggregate';
import { Offer } from '../../offers/offer.aggregate';
import { ETitleType } from '../../offers/title-type.enum';
import type { IndexForecast } from '../../index-forecasts/index-forecast.aggregate';
import { InvestmentInputs } from '../investment-inputs.vo';
import { SimulationCalculationService } from '../simulation-calculation.domain-service';
import { SimulationResult } from '../simulation-result.vo';
import { Simulation } from '../simulation.aggregate';
import {
  CALCULATED_AT,
  calculationService,
  cause,
  cdiCurve,
  cdiForecast,
  investment,
  offer,
} from './simulation-fixture';

// After the end of the fixture curve's values.
// A business day before the fixture curve's first start.
const UNCOVERED_INVESTMENT_DATE = '2025-12-31';

function simulation(chosen: Offer, inputs: InvestmentInputs): Simulation {
  return Simulation.create(
    { ownerId: 'owner-id', offerId: chosen.id, investment: inputs },
    cause(),
    CALCULATED_AT,
  );
}

function calculate({
  offer: chosen,
  inputs = investment(),
  curve = null,
  forecast = null,
}: {
  readonly offer: Offer;
  readonly inputs?: InvestmentInputs;
  readonly curve?: Curve | null;
  readonly forecast?: IndexForecast | null;
}) {
  return calculationService.calculate({
    simulation: simulation(chosen, inputs),
    premises: { offer: chosen, curve, forecast },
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
            curve: null,
            forecast: null,
          })
          .isOk(),
      ).toBe(true);
    });

    it('rejects scenario and calculator rules', () => {
      expect(
        calculationService.validate(investment({ principal: Money.of('0') }), {
          offer: offer(),
          curve: null,
          forecast: null,
        }).error.code,
      ).toBe(EAppErrorCode.INVESTMENT_PRINCIPAL_INVALID);
      expect(
        calculationService.validate(
          investment({ investmentDate: '2026-01-03' }),
          { offer: offer(), curve: null, forecast: null },
        ).error.code,
      ).toBe(EAppErrorCode.INVESTMENT_DATE_NOT_BUSINESS_DAY);
      expect(
        calculationService.validate(investment(), {
          offer: offer(percentageOf(EEconomicIndex.CDI)),
          curve: null,
          forecast: null,
        }).error.code,
      ).toBe(EAppErrorCode.INVESTMENT_CURVE_REQUIRED);
    });

    it('does not check curve coverage', () => {
      const curve = cdiCurve();

      expect(
        calculationService
          .validate(
            investment({
              curveId: curve.id,
              investmentDate: UNCOVERED_INVESTMENT_DATE,
            }),
            {
              offer: offer(percentageOf(EEconomicIndex.CDI)),
              curve,
              forecast: null,
            },
          )
          .isOk(),
      ).toBe(true);
    });
  });

  describe('calculate', () => {
    it('returns the result of the premises with their revisions', () => {
      const curve = cdiCurve();
      const outcome = calculate({
        offer: offer(percentageOf(EEconomicIndex.CDI)),
        inputs: investment({ curveId: curve.id }),
        curve,
      });

      if (outcome.kind !== 'CALCULATED') throw new Error(outcome.kind);
      expect(outcome.simulationRevision).toBe(1);
      expect(
        outcome.result.inputFingerprint.equals(
          SimulationResult.inputFingerprintFor(
            {
              revision: 1,
              investmentDate: CalendarDate.of('2026-01-02'),
              curveId: curve.id,
              forecastId: null,
            },
            {
              offer: { titleType: ETitleType.CDB, termsRevision: 1 },
              curve,
              forecast: null,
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
      expect(outcome.reason.code).toBe(EAppErrorCode.INVESTMENT_CURVE_REQUIRED);
      expect(
        outcome.inputFingerprint.equals(
          SimulationResult.inputFingerprintFor(
            {
              revision: 1,
              investmentDate: CalendarDate.of('2026-01-02'),
              curveId: null,
              forecastId: null,
            },
            {
              offer: { titleType: ETitleType.CDB, termsRevision: 1 },
              curve: null,
              forecast: null,
            },
          ),
        ),
      ).toBe(true);
    });

    it('returns missing curve coverage as an invalid outcome', () => {
      const curve = cdiCurve();
      const chosen = offer(percentageOf(EEconomicIndex.CDI));

      const outcome = calculate({
        offer: chosen,
        inputs: investment({
          curveId: curve.id,
          investmentDate: UNCOVERED_INVESTMENT_DATE,
        }),
        curve,
      });

      expect(outcome.kind === 'INVALID' && outcome.reason.code).toBe(
        EAppErrorCode.INVESTMENT_CURVE_COVERAGE_MISSING,
      );
    });

    it('reads the published values, then the forecast of the user', () => {
      const cdi = percentageOf(EEconomicIndex.CDI);
      const curve = cdiCurve('2026-01-02');
      const forecast = cdiForecast();
      const outcome = calculate({
        offer: offer(cdi),
        inputs: investment({ forecastId: forecast.id }),
        curve,
        forecast,
      });

      if (outcome.kind !== 'CALCULATED') throw new Error(outcome.kind);
      // One day at the published 0.05% a year, and one at the expected 50%.
      expect(
        outcome.result.projection.gross.rateOfReturn.forPeriod.toFixed(10),
      ).toBe('0.0016122705');
      expect(
        outcome.result.inputFingerprint.equals(
          SimulationResult.inputFingerprintFor(
            {
              revision: 1,
              investmentDate: CalendarDate.of('2026-01-02'),
              curveId: null,
              forecastId: forecast.id,
            },
            {
              offer: { titleType: ETitleType.CDB, termsRevision: 1 },
              curve,
              forecast,
            },
          ),
        ),
      ).toBe(true);
    });

    it('refuses a forecast of another index', () => {
      const curve = cdiCurve();
      const forecast = cdiForecast();

      const outcome = calculate({
        offer: offer(percentageOf(EEconomicIndex.SELIC)),
        inputs: investment({ forecastId: forecast.id }),
        curve,
        forecast,
      });

      expect(outcome.kind === 'INVALID' && outcome.reason.code).toBe(
        EAppErrorCode.INVESTMENT_CURVE_INCOMPATIBLE,
      );
    });

    it('refuses a forecast other than the referenced one', () => {
      const curve = cdiCurve();

      expect(() =>
        calculate({
          offer: offer(percentageOf(EEconomicIndex.CDI)),
          inputs: investment({ curveId: curve.id }),
          curve,
          forecast: cdiForecast(),
        }),
      ).toThrow(DomainError);
    });

    it('refuses a curve other than the referenced one', () => {
      expect(() =>
        calculate({
          offer: offer(percentageOf(EEconomicIndex.CDI)),
          inputs: investment({ curveId: 'other-curve' }),
          curve: cdiCurve(),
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
          { offer: chosen, curve: null, forecast: null },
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
            premises: { offer: chosen, curve: null, forecast: null },
            calculatedAt: CALCULATED_AT,
          }),
          CALCULATED_AT,
        );

        expect(
          SimulationCalculationService.isCurrent(recorded, {
            offer: chosen,
            curve: null,
            forecast: null,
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
          premises: { offer: chosen, curve: null, forecast: null },
          calculatedAt: CALCULATED_AT,
        }),
        CALCULATED_AT,
      );

      chosen.markPersisted();
      chosen.edit(
        { maturityDate: CalendarDate.of('2026-01-07') },
        CALCULATED_AT,
      );

      expect(chosen.termsRevision).toBe(2);
      expect(
        SimulationCalculationService.isCurrent(recorded, {
          offer: chosen,
          curve: null,
          forecast: null,
        }),
      ).toBe(false);
    });

    it('treats missing premises as current only for the outcome recorded for them', () => {
      const chosen = offer();
      const recorded = simulation(chosen, investment());
      recorded.recordCalculation(
        calculationService.calculate({
          simulation: recorded,
          premises: { offer: chosen, curve: null, forecast: null },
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
