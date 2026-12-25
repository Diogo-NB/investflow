import { CalendarDate, Money } from '@investflow/shared-domain';
import Decimal from 'decimal.js';
import { InvestmentTerm } from '../../calculations/investment-term.vo';
import { ETitleType } from '../../offers/title-type.enum';
import { ESimulationCalculationStatus } from '../../simulations/simulation-calculation.vo';
import { SimulationResult } from '../../simulations/simulation-result.vo';
import {
  ComparedResult,
  ComparedSimulation,
  ComparedSimulationProps,
} from '../compared-simulation.vo';

export const REVISION = 2;

export function inputFingerprint(simulationRevision = REVISION) {
  return SimulationResult.inputFingerprintFor(
    {
      revision: simulationRevision,
      investmentDate: CalendarDate.of('2026-01-02'),
      curveId: null,
      forecastId: null,
    },
    {
      offer: {
        titleType: ETitleType.CDB,
        termsRevision: 1,
        maturityDate: CalendarDate.of('2030-01-02'),
      },
      curve: null,
      forecast: null,
    },
  );
}

export const term = (
  investmentDate: string,
  maturityDate: string,
  businessDays = 500,
) =>
  InvestmentTerm.of({
    investmentDate: CalendarDate.of(investmentDate),
    maturityDate: CalendarDate.of(maturityDate),
    businessDays,
  });

export function comparedResult(
  overrides: Partial<ComparedResult> = {},
): ComparedResult {
  return {
    inputFingerprint: inputFingerprint(),
    principal: Money.of('10000'),
    term: term('2026-01-02', '2028-01-03'),
    netFinalBalance: Money.of('12000'),
    netAnnualReturn: new Decimal('0.1'),
    ...overrides,
  };
}

// Calculated from its current premises unless overridden.
export function comparedSimulation(
  id: string,
  lastResult: ComparedResult | null = comparedResult(),
  overrides: Partial<Omit<ComparedSimulationProps, 'id' | 'lastResult'>> = {},
): ComparedSimulation {
  return ComparedSimulation.create({
    id,
    calculationStatus: ESimulationCalculationStatus.CALCULATED,
    currentInputFingerprint: inputFingerprint(),
    lastResult,
    ...overrides,
  });
}
