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
import type { IndexHistory } from '../index-histories/index-history.aggregate';
import { IndexValuesUsedBuilder } from '../index-values-used/index-values-used-builder.domain-service';
import type { Offer } from '../offers/offer.aggregate';
import type { TitleTerms } from '../offers/title-terms.vo';
import type { IndexForecast } from '../index-forecasts/index-forecast.aggregate';
import type { InvestmentInputs } from './investment-inputs.vo';
import type { SimulationCalculationOutcome } from './simulation-calculation.vo';
import { SimulationResult } from './simulation-result.vo';
import type { Simulation, SimulationTermsSource } from './simulation.aggregate';

// What a calculation reads besides the simulation; null when one of them was
// deleted.
export type SimulationCalculationPremises = (
  | { readonly offer: Offer; readonly ownTerms?: never }
  | { readonly offer: null; readonly ownTerms: TitleTerms }
) & {
  // Null for a fixed rate.
  readonly indexValues: {
    readonly history: IndexHistory;
    readonly forecast: IndexForecast;
  } | null;
};

export class SimulationCalculationService {
  constructor(private readonly calculator: InvestmentCalculator) {}

  static termsOf(
    source:
      | Pick<SimulationTermsSource, 'ownTerms'>
      | SimulationCalculationPremises,
    offer: Offer | null,
  ): TitleTerms {
    const terms = source.ownTerms ?? offer?.terms;
    if (terms) return terms;
    throw new DomainError('Os termos da simulação estão indisponíveis.', {
      code: EAppErrorCode.INVESTMENT_SCENARIO_INVARIANT,
      kind: 'unexpected',
    });
  }

  // Every rule a request can reject before saving. Whether every date has a value
  // needs the whole calculation and is found only by calculate().
  validate(
    investment: InvestmentInputs,
    premises: SimulationCalculationPremises,
  ): Result<InvestmentScenario, InvestmentCalculationError> {
    const { offer, indexValues } = premises;
    const terms = SimulationCalculationService.termsOf(premises, offer);
    return InvestmentScenario.create({
      principal: investment.principal,
      investmentDate: investment.investmentDate,
      maturityDate: terms.maturityDate,
      titleType: terms.titleType,
      remuneration: terms.remunerationTerms,
      indexValues:
        indexValues &&
        IndexValuesUsedBuilder.build(indexValues.history, indexValues.forecast),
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
  calculate({
    simulation,
    premises,
    calculatedAt,
  }: {
    readonly simulation: Simulation;
    readonly premises: SimulationCalculationPremises;
    readonly calculatedAt: UtcInstant;
  }): SimulationCalculationOutcome {
    const { investment } = simulation;
    const forecastId = premises.indexValues?.forecast.id ?? null;
    if (forecastId !== investment.forecastId) {
      throw new DomainError('A previsão não é a escolhida no investimento.', {
        code: EAppErrorCode.INVESTMENT_SCENARIO_INVARIANT,
        kind: 'unexpected',
        metadata: {
          expectedForecastId: investment.forecastId,
          actualForecastId: forecastId,
        },
      });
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
        calculatedAt,
      }),
    };
  }

  static inputFingerprintOf(
    simulation: Simulation,
    premises: SimulationCalculationPremises | null,
  ): InputFingerprint {
    const { investmentDate, forecastId } = simulation.investment;
    return SimulationResult.inputFingerprintFor(
      { revision: simulation.revision, investmentDate, forecastId },
      {
        offer: premises?.offer ?? null,
        ownTerms: premises ? simulation.ownTerms : null,
        forecast: premises?.indexValues?.forecast ?? null,
      },
    );
  }
}
