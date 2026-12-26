import {
  ESimulationCalculationCauseKind,
  ESimulationCalculationStatus,
  InvestmentInputs,
  InvestmentProjection,
  InvestmentTerm,
  Simulation,
  SimulationCalculation,
  SimulationResult,
  type SimulationTermsSource,
} from '@investflow/investment-simulator-domain';
import {
  AppErrorMetadata,
  CalendarDate,
  EAppErrorCode,
  InputFingerprint,
  Money,
  Rate,
  UtcInstant,
} from '@investflow/shared-domain';
import { Prisma } from '@prisma/client';
import {
  BalanceEvolutionMapper,
  balanceEvolutionSelect,
} from './balance-evolution.mapper';

import {
  TitleTermsMapper,
  titleTermsSelect,
} from '../../offers/persistence/title-terms.mapper';

export const simulationInclude = {
  ownTerms: { select: titleTermsSelect },
  calculation: true,
  result: {
    include: { monthlyBalances: balanceEvolutionSelect.monthlyBalances },
  },
} satisfies Prisma.SimulationInclude;

export type SimulationRecord = Prisma.SimulationGetPayload<{
  include: typeof simulationInclude;
}>;

type SimulationResultRecord = NonNullable<SimulationRecord['result']>;
type SimulationCalculationRecord = NonNullable<SimulationRecord['calculation']>;

export interface SimulationPersistenceData {
  readonly simulation: Prisma.SimulationUncheckedCreateInput;
  readonly calculation: Prisma.SimulationCalculationUncheckedCreateInput;
}

export type SimulationResultPersistenceData = Omit<
  Prisma.SimulationResultUncheckedCreateInput,
  'simulationId' | 'monthlyBalances'
>;

function money(value: Prisma.Decimal): Money {
  return Money.of(value.toFixed());
}

export class SimulationMapper {
  static toDomain(record: SimulationRecord): Simulation {
    const termsSource: SimulationTermsSource =
      record.offerId !== null
        ? { offerId: record.offerId, ownTerms: null, basedOnOfferId: null }
        : {
            offerId: null,
            ownTerms: TitleTermsMapper.toDomain(
              TitleTermsMapper.ofSimulation({
                offer: null,
                ownTerms: record.ownTerms,
              }),
            ),
            basedOnOfferId: record.basedOnOfferId,
          };
    return Simulation.reconstitute({
      id: record.id,
      ownerId: record.ownerId,
      termsSource,
      investment: InvestmentInputs.create({
        principal: money(record.principal),
        investmentDate: CalendarDate.fromUtcDate(record.investmentDate).value,
        forecastId: record.forecastId,
      }),
      revision: record.revision,
      calculation: SimulationMapper.calculationToDomain(record.calculation),
      result: record.result
        ? SimulationMapper.resultToDomain(record.result)
        : null,
      deletedAt: record.deletedAt
        ? UtcInstant.fromDate(record.deletedAt).value
        : null,
    });
  }

  static toPersistence(simulation: Simulation): SimulationPersistenceData {
    const { investment } = simulation;
    return {
      simulation: {
        id: simulation.id,
        ownerId: simulation.ownerId,
        offerId: simulation.offerId,
        basedOnOfferId: simulation.basedOnOfferId,
        forecastId: investment.forecastId,
        principal: investment.principal.amount.toFixed(),
        investmentDate: investment.investmentDate.toUtcDate(),
        revision: simulation.revision,
        deletedAt: simulation.deletedAt?.date ?? null,
      },
      calculation: SimulationMapper.calculationToPersistence(
        simulation.id,
        simulation.calculation,
      ),
    };
  }

  // Every simulation is saved with its calculation row.
  private static calculationToDomain(
    record: SimulationCalculationRecord | null,
  ): SimulationCalculation {
    if (!record) throw new Error('Simulation without a calculation row');
    return SimulationCalculation.reconstitute({
      status: record.status as ESimulationCalculationStatus,
      changedAt: UtcInstant.fromDate(record.changedAt).value,
      cause: {
        kind: record.causeKind as ESimulationCalculationCauseKind,
        actorId: record.causeActorId,
      },
      simulationRevision: record.simulationRevision,
      inputFingerprint: record.inputFingerprint
        ? InputFingerprint.restore(record.inputFingerprint)
        : null,
      reason: record.reasonCode
        ? {
            code: record.reasonCode as EAppErrorCode,
            metadata: (record.reasonMetadata ?? {}) as AppErrorMetadata,
          }
        : null,
    });
  }

  private static calculationToPersistence(
    simulationId: string,
    calculation: SimulationCalculation,
  ): SimulationPersistenceData['calculation'] {
    const { cause, reason } = calculation;
    return {
      simulationId,
      status: calculation.status,
      changedAt: calculation.changedAt.date,
      causeKind: cause.kind,
      causeActorId: cause.actorId,
      simulationRevision: calculation.simulationRevision,
      inputFingerprint: calculation.inputFingerprint?.toString() ?? null,
      reasonCode: reason?.code ?? null,
      reasonMetadata: reason
        ? (reason.metadata as Prisma.InputJsonObject)
        : Prisma.DbNull,
    };
  }

  // The stored outcomes and rates of return are a read model; the domain
  // derives them again from the balances and taxes.
  private static resultToDomain(
    record: SimulationResultRecord,
  ): SimulationResult {
    return SimulationResult.create({
      inputFingerprint: InputFingerprint.restore(record.inputFingerprint),
      projection: InvestmentProjection.create({
        term: InvestmentTerm.of({
          investmentDate: CalendarDate.fromUtcDate(record.investmentDate).value,
          maturityDate: CalendarDate.fromUtcDate(record.maturityDate).value,
          businessDays: record.businessDays,
        }),
        balanceEvolution: BalanceEvolutionMapper.toDomain(record),
        taxes: {
          iof: {
            base: money(record.taxableEarnings),
            rate: record.iofRate ? Rate.of(record.iofRate.toFixed()) : null,
            amount: money(record.iof),
          },
          incomeTax: {
            base: money(record.incomeTaxBase),
            rate: record.incomeTaxRate
              ? Rate.of(record.incomeTaxRate.toFixed())
              : null,
            amount: money(record.incomeTax),
          },
          total: money(record.totalTaxes),
        },
        custodyFee: money(record.custodyFee),
      }),
      calculatedAt: UtcInstant.fromDate(record.calculatedAt).value,
    });
  }

  static resultToPersistence(
    result: SimulationResult,
  ): SimulationResultPersistenceData {
    const { projection } = result;
    const { term, taxes, custodyFee, gross, net } = projection;
    return {
      inputFingerprint: result.inputFingerprint.toString(),
      calculatedAt: result.calculatedAt.date,
      investmentDate: term.investmentDate.toUtcDate(),
      maturityDate: term.maturityDate.toUtcDate(),
      businessDays: term.businessDays,
      holdingPeriodCalendarDays: term.calendarDays,
      principal: projection.principal.amount.toFixed(),
      grossBalance: gross.finalBalance.amount.toFixed(),
      grossEarnings: gross.earnings.amount.toFixed(),
      netBalance: net.finalBalance.amount.toFixed(),
      taxableEarnings: taxes.iof.base.amount.toFixed(),
      iofRate: taxes.iof.rate?.value.toFixed() ?? null,
      iof: taxes.iof.amount.amount.toFixed(),
      incomeTaxBase: taxes.incomeTax.base.amount.toFixed(),
      incomeTaxRate: taxes.incomeTax.rate?.value.toFixed() ?? null,
      incomeTax: taxes.incomeTax.amount.amount.toFixed(),
      totalTaxes: taxes.total.amount.toFixed(),
      custodyFee: custodyFee.amount.toFixed(),
      grossPeriodReturn: gross.rateOfReturn.forPeriod.toFixed(),
      grossAnnualReturn: gross.rateOfReturn.annual.toFixed(),
      grossMonthlyReturn: gross.rateOfReturn.monthly.toFixed(),
      netPeriodReturn: net.rateOfReturn.forPeriod.toFixed(),
      netAnnualReturn: net.rateOfReturn.annual.toFixed(),
      netMonthlyReturn: net.rateOfReturn.monthly.toFixed(),
    };
  }
}
