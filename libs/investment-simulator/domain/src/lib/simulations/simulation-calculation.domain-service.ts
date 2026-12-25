import {
  DomainError,
  EAppErrorCode,
  InputFingerprint,
  Result,
  UtcInstant,
} from '@investflow/shared-domain';
import { InvestmentCalculationError } from '../calculations/investment-calculation.error';
import type { InvestmentCalculator } from '../calculations/investment-calculator.domain-service';
import { InvestmentScenario } from '../calculations/investment-scenario.vo';
import type { Curve } from '../curves/curve.aggregate';
import { IndexValuePathBuilder } from '../index-value-paths/index-value-path-builder.domain-service';
import type { Offer } from '../offers/offer.aggregate';
import type { IndexForecast } from '../index-forecasts/index-forecast.aggregate';
import type { InvestmentInputs } from './investment-inputs.vo';
import type { SimulationCalculationOutcome } from './simulation-calculation.vo';
import {
  type IndexValuesVersion,
  SimulationResult,
} from './simulation-result.vo';
import type { Simulation } from './simulation.aggregate';

// What a calculation reads besides the simulation; null when one of them was
// deleted.
export interface SimulationCalculationPremises {
  readonly offer: Offer;
  // Null for a fixed rate.
  readonly curve: Curve | null;
  // Null when the simulation follows the curve.
  readonly forecast: IndexForecast | null;
}

export class SimulationCalculationService {
  constructor(private readonly calculator: InvestmentCalculator) {}

  // Every rule a request can reject before saving; curve coverage needs the
  // whole calculation and is found only by calculate().
  validate(
    investment: InvestmentInputs,
    { offer, curve, forecast }: SimulationCalculationPremises,
  ): Result<InvestmentScenario, InvestmentCalculationError> {
    return InvestmentScenario.create({
      principal: investment.principal,
      investmentDate: investment.investmentDate,
      maturityDate: offer.maturityDate,
      titleType: offer.titleType,
      remuneration: offer.remunerationTerms,
      indexValues:
        curve &&
        (forecast
          ? IndexValuePathBuilder.followingForecast(curve, forecast)
          : IndexValuePathBuilder.followingMarket(curve)),
    });
  }

  // Whether the recorded outcome already applies to the current premises, so
  // calculating again would change nothing. Missing premises are current for
  // the INVALID outcome recorded for them.
  static isCurrent(
    simulation: Simulation,
    premises: SimulationCalculationPremises | null,
  ): boolean {
    return simulation.calculation.appliesTo(
      SimulationCalculationService.inputFingerprintOf(simulation, premises),
    );
  }

  // A broken business rule is an INVALID outcome; a technical failure throws
  // so the calculation is retried.
  calculate(
    simulation: Simulation,
    premises: SimulationCalculationPremises,
    at: UtcInstant,
  ): SimulationCalculationOutcome {
    const { investment } = simulation;
    const curveId = premises.curve?.id ?? null;
    const forecastId = premises.forecast?.id ?? null;
    if (
      curveId !== investment.curveId ||
      forecastId !== investment.forecastId
    ) {
      throw new DomainError(
        'Os valores do índice não são os escolhidos no investimento.',
        {
          code: EAppErrorCode.INVESTMENT_SCENARIO_INVARIANT,
          kind: 'unexpected',
          metadata: {
            expectedCurveId: investment.curveId,
            actualCurveId: curveId,
            expectedForecastId: investment.forecastId,
            actualForecastId: forecastId,
          },
        },
      );
    }
    const simulationRevision = simulation.revision;
    const inputFingerprint = SimulationCalculationService.inputFingerprintOf(
      simulation,
      premises,
    );

    const scenario = this.validate(investment, premises);
    if (scenario.isErr()) {
      return {
        kind: 'INVALID',
        simulationRevision,
        inputFingerprint,
        reason: scenario.error,
      };
    }
    const projection = this.calculator.calculate(scenario.value);
    if (projection.isErr()) {
      if (projection.error.kind === 'unexpected') throw projection.error;
      return {
        kind: 'INVALID',
        simulationRevision,
        inputFingerprint,
        reason: projection.error,
      };
    }
    return {
      kind: 'CALCULATED',
      simulationRevision,
      result: SimulationResult.create({
        inputFingerprint,
        projection: projection.value,
        calculatedAt: at,
      }),
    };
  }

  static inputFingerprintOf(
    simulation: Simulation,
    premises: SimulationCalculationPremises | null,
  ): InputFingerprint {
    return SimulationResult.inputFingerprintFor({
      simulationRevision: simulation.revision,
      offer: premises?.offer ?? null,
      indexValues:
        premises && SimulationCalculationService.indexValuesVersionOf(premises),
      investmentDate: simulation.investment.investmentDate,
    });
  }

  private static indexValuesVersionOf({
    curve,
    forecast,
  }: SimulationCalculationPremises): IndexValuesVersion | null {
    if (!curve) return null;
    return forecast
      ? {
          kind: 'FORECAST',
          valuesRevision: forecast.valuesRevision,
          index: forecast.index,
          publishedThrough: curve.lastInterval.range.end,
        }
      : { kind: 'CURVE', valuesRevision: curve.valuesRevision };
  }
}
