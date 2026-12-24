import {
  type AssumedCurveValues,
  type EEconomicIndex,
  IOF_EXEMPT_FROM_CALENDAR_DAYS,
  LCI_LCA_TAXED_FROM,
  MonthlyIndexation,
  RemainingTerm,
  type SimulationAssumptions,
  SimulationResultValidity,
} from '@investflow/investment-simulator-domain';
import { CalendarDate } from '@investflow/shared-domain';
import { Prisma } from '@prisma/client';
import { followsMarket } from '../../curves/queries/curve-projection';
import {
  OfferSummary,
  offerSummarySelect,
  toOfferSummary,
} from '../../offers/queries/offer-projection';

// Shared by the workspace and the comparison, which show each simulation the
// same way.

export interface InvestmentOutput {
  readonly principal: string;
  readonly investmentDate: string;
  // Null for fixed rates and on a user's forecast.
  readonly curveId: string | null;
  readonly userForecastId: string | null;
}

// Decimal fractions: 0.1028 is 10.28%.
export interface RateOfReturnOutput {
  readonly forPeriod: string;
  // Over 252 business days a year.
  readonly annual: string;
  // The constant monthly rate equivalent to the annual one.
  readonly monthly: string;
}

// What the investor has at maturity on one basis, gross or net of taxes and the
// custody fee.
export interface MaturityOutcomeOutput {
  readonly finalBalance: string;
  readonly earnings: string;
  readonly rateOfReturn: RateOfReturnOutput;
}

export interface TaxOutput {
  readonly base: string;
  readonly rate: string | null;
  readonly amount: string;
  // The calculation written out with its values, for display.
  readonly formula: string;
}

// An investment held to maturity, as last calculated successfully.
export interface SimulationResultOutput {
  readonly calculatedAt: string;
  readonly principal: string;
  // The period calculated, which later edits may have changed. Business days
  // drive interest and returns; calendar days drive taxes.
  readonly term: {
    readonly investmentDate: string;
    readonly maturityDate: string;
    // Maturity, or the next business day when it is not one.
    readonly paymentDate: string;
    readonly businessDays: number;
    readonly calendarDays: number;
  };
  readonly gross: MaturityOutcomeOutput;
  readonly net: MaturityOutcomeOutput;
  // Why gross and net differ.
  readonly taxes: {
    // rate is null when the term is exempt from IOF.
    readonly iof: TaxOutput;
    // rate is null when the investment is exempt from income tax.
    readonly incomeTax: TaxOutput;
    readonly total: string;
  };
  // Zero for the titles that pay none.
  readonly custodyFee: string;
}

export interface SimulationCalculationOutput {
  readonly status: 'PENDING' | 'CALCULATED' | 'INVALID' | 'FAILED';
  readonly changedAt: string;
  // Why the calculation was last queued.
  readonly cause: {
    readonly kind:
      | 'CREATED'
      | 'SIMULATION_EDITED'
      | 'METHODOLOGY_CHANGED'
      | 'RETRY_REQUESTED'
      | 'PREMISES_CHANGED';
  };
  // Only for INVALID: the stable error code and its details, such as the
  // uncovered curve ranges.
  readonly reason: {
    readonly code: string;
    readonly metadata: Record<string, unknown>;
  } | null;
}

export interface SimulationWorkspaceProjection {
  readonly simulation: {
    readonly id: string;
    readonly revision: number;
    readonly investment: InvestmentOutput;
  };
  // Also when deleted, so the screen can ask for another one. A
  // simulation-scoped offer holds the simulation's own terms; basedOn is the
  // offer they came from, also when deleted, and null for terms typed from
  // scratch.
  readonly offer: OfferSummary & {
    readonly deleted: boolean;
    readonly scope: 'CATALOG' | 'SIMULATION';
    readonly basedOn: (OfferSummary & { readonly deleted: boolean }) | null;
  };
  // Null on a user's forecast.
  readonly curve: {
    readonly id: string;
    readonly name: string;
    readonly deleted: boolean;
    readonly followsMarket: boolean;
    // The curve's last declared date.
    readonly lastIntervalEnd: string;
    // What the calculation reads after it, until the current maturity.
    readonly assumedValues: {
      // Dates that follow the market forecast; null when none does.
      readonly forecast: {
        readonly surveyDate: string;
        readonly startDate: string;
        readonly endDate: string;
      } | null;
      // The first date that holds the last value known; null when none does.
      readonly heldFrom: string | null;
    };
  } | null;
  // Null unless the simulation is on one.
  readonly userForecast: {
    readonly id: string;
    readonly name: string;
    readonly deleted: boolean;
    // The first date whose value comes from it, until the current maturity;
    // null when every value read is already published.
    readonly usedFrom: string | null;
  } | null;
  // When a price index corrects the balance, by the market's usual contract:
  // every month on this day, or on the last one of a shorter month, by the
  // index of so many months before. Null for the other remunerations.
  readonly priceIndexUpdate: {
    readonly index: EEconomicIndex;
    readonly dayOfMonth: number;
    readonly indexLagMonths: number;
  } | null;
  // What the title charges for its custody, on the balance above the exempt
  // one. The exemption is applied as if the owner had no other such title. Null
  // when it charges nothing.
  readonly custodyFeeRule: {
    readonly annualRate: string;
    readonly exemptBalance: string;
  } | null;
  readonly calculation: SimulationCalculationOutput;
  // Calculated from the current premises with nothing queued, so the result
  // shown is final. The premises are the simulation, its offer's terms, its
  // curve's values, and the rules of its calculation.
  readonly isSettled: boolean;
  // From today's UTC date and the current investment and maturity dates, in
  // any status; null without an offer or when maturity precedes investment.
  readonly remainingTerm: {
    readonly phase: 'NOT_STARTED' | 'RUNNING' | 'MATURED';
    readonly calendarDays: number;
    readonly years: number;
    readonly months: number;
    readonly days: number;
  } | null;
  // The last successful calculation; null until the first one.
  readonly result: SimulationResultOutput | null;
}

const resultSelect = {
  calculatedAt: true,
  investmentDate: true,
  maturityDate: true,
  principal: true,
  grossBalance: true,
  grossEarnings: true,
  iof: true,
  incomeTax: true,
  totalTaxes: true,
  custodyFee: true,
  netBalance: true,
  holdingPeriodCalendarDays: true,
  taxableEarnings: true,
  incomeTaxBase: true,
  iofRate: true,
  incomeTaxRate: true,
  businessDays: true,
  netAnnualReturn: true,
  netMonthlyReturn: true,
  netPeriodReturn: true,
  grossAnnualReturn: true,
  grossMonthlyReturn: true,
  grossPeriodReturn: true,
} satisfies Prisma.SimulationResultSelect;

type NumericString = `${number}`;

const money = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

const percent = new Intl.NumberFormat('pt-BR', {
  style: 'percent',
  maximumFractionDigits: 4,
});

// Intl formats numeric strings exactly, rounding only the displayed digits.
const asNumeric = (value: Prisma.Decimal) => value.toFixed() as NumericString;

function taxFormula(
  base: Prisma.Decimal,
  rate: Prisma.Decimal,
  amount: Prisma.Decimal,
): string {
  return `${money.format(asNumeric(base))} × ${percent.format(asNumeric(rate))} = ${money.format(asNumeric(amount))}`;
}

const IOF_EXEMPT_FORMULA = `Isento: prazo de ${IOF_EXEMPT_FROM_CALENDAR_DAYS} dias ou mais`;
const INCOME_TAX_EXEMPT_FORMULA = `Isento: regra de LCI e LCA anterior a ${LCI_LCA_TAXED_FROM.toPtBrString()}`;

export const simulationWorkspaceSelect = {
  id: true,
  revision: true,
  principal: true,
  investmentDate: true,
  curveId: true,
  offer: {
    select: {
      ...offerSummarySelect,
      deletedAt: true,
      scope: true,
      basedOnOffer: { select: { ...offerSummarySelect, deletedAt: true } },
    },
  },
  userForecast: { select: { id: true, name: true, deletedAt: true } },
  curve: {
    select: {
      id: true,
      ownerId: true,
      index: true,
      name: true,
      deletedAt: true,
      intervals: {
        select: { endDate: true },
        orderBy: { startDate: 'desc' },
        take: 1,
      },
    },
  },
  calculation: {
    select: {
      status: true,
      changedAt: true,
      causeKind: true,
      reasonCode: true,
      reasonMetadata: true,
    },
  },
  result: { select: resultSelect },
} satisfies Prisma.SimulationSelect;

export type SimulationWorkspaceRecord = Prisma.SimulationGetPayload<{
  select: typeof simulationWorkspaceSelect;
}>;

type ResultRecord = NonNullable<SimulationWorkspaceRecord['result']>;

export function toSimulationWorkspace(
  record: SimulationWorkspaceRecord,
  validity: SimulationResultValidity,
  {
    indexation,
    assumedValues,
    userForecastUsedFrom,
    custodyFee,
  }: SimulationAssumptions,
  today: CalendarDate,
): SimulationWorkspaceProjection {
  const { offer, curve, userForecast, calculation } = record;
  if (!calculation) {
    throw new Error(`Simulation ${record.id} without a calculation row`);
  }
  const investmentDate = CalendarDate.fromUtcDate(record.investmentDate).value;
  const maturityDate = CalendarDate.fromUtcDate(offer.maturityDate).value;
  const remainingTerm = offer.deletedAt
    ? null
    : RemainingTerm.at(today, investmentDate, maturityDate);
  return {
    simulation: {
      id: record.id,
      revision: record.revision,
      investment: {
        principal: record.principal.toFixed(),
        investmentDate: investmentDate.toIsoString(),
        curveId: userForecast ? null : record.curveId,
        userForecastId: userForecast?.id ?? null,
      },
    },
    offer: {
      ...toOfferSummary(offer),
      deleted: offer.deletedAt !== null,
      scope: offer.scope,
      basedOn: offer.basedOnOffer && {
        ...toOfferSummary(offer.basedOnOffer),
        deleted: offer.basedOnOffer.deletedAt !== null,
      },
    },
    // Also null when the curve was chosen between the two reads; the screen asks
    // again while that change is calculated.
    curve:
      curve && assumedValues && !userForecast
        ? toWorkspaceCurve(curve, assumedValues)
        : null,
    userForecast: userForecast && {
      id: userForecast.id,
      name: userForecast.name,
      deleted: userForecast.deletedAt !== null,
      usedFrom: userForecastUsedFrom?.toIsoString() ?? null,
    },
    priceIndexUpdate:
      indexation instanceof MonthlyIndexation
        ? {
            index: indexation.index,
            dayOfMonth: indexation.anniversaryDay,
            indexLagMonths: indexation.lagMonths,
          }
        : null,
    custodyFeeRule: custodyFee && {
      annualRate: custodyFee.annualRate.value.toFixed(),
      exemptBalance: custodyFee.exemptBalance.amount.toFixed(),
    },
    calculation: {
      status: calculation.status,
      changedAt: calculation.changedAt.toISOString(),
      cause: { kind: calculation.causeKind },
      reason: calculation.reasonCode
        ? {
            code: calculation.reasonCode,
            metadata: (calculation.reasonMetadata ?? {}) as Record<
              string,
              unknown
            >,
          }
        : null,
    },
    isSettled: validity.isSettled,
    remainingTerm: remainingTerm && {
      phase: remainingTerm.phase,
      calendarDays: remainingTerm.calendarDays,
      years: remainingTerm.years,
      months: remainingTerm.months,
      days: remainingTerm.days,
    },
    result: record.result && toResultOutput(record.result),
  };
}

function toWorkspaceCurve(
  curve: NonNullable<SimulationWorkspaceRecord['curve']>,
  { forecast, heldFrom }: AssumedCurveValues,
): NonNullable<SimulationWorkspaceProjection['curve']> {
  return {
    id: curve.id,
    name: curve.name,
    deleted: curve.deletedAt !== null,
    followsMarket: followsMarket(curve),
    lastIntervalEnd: CalendarDate.fromUtcDate(
      curve.intervals[0].endDate,
    ).value.toIsoString(),
    assumedValues: {
      forecast: forecast && {
        surveyDate: forecast.surveyDate.toIsoString(),
        startDate: forecast.range.start.toIsoString(),
        endDate: forecast.range.end.toIsoString(),
      },
      heldFrom: heldFrom?.toIsoString() ?? null,
    },
  };
}

function toResultOutput(record: ResultRecord): SimulationResultOutput {
  const investmentDate = CalendarDate.fromUtcDate(record.investmentDate).value;
  return {
    calculatedAt: record.calculatedAt.toISOString(),
    principal: record.principal.toFixed(),
    term: {
      investmentDate: investmentDate.toIsoString(),
      maturityDate: CalendarDate.fromUtcDate(
        record.maturityDate,
      ).value.toIsoString(),
      // The holding period the taxes counted ends on it.
      paymentDate: investmentDate
        .addDays(record.holdingPeriodCalendarDays)
        .toIsoString(),
      businessDays: record.businessDays,
      calendarDays: record.holdingPeriodCalendarDays,
    },
    gross: {
      finalBalance: record.grossBalance.toFixed(),
      earnings: record.grossEarnings.toFixed(),
      rateOfReturn: {
        forPeriod: record.grossPeriodReturn.toFixed(),
        annual: record.grossAnnualReturn.toFixed(),
        monthly: record.grossMonthlyReturn.toFixed(),
      },
    },
    net: {
      finalBalance: record.netBalance.toFixed(),
      earnings: record.netBalance.minus(record.principal).toFixed(),
      rateOfReturn: {
        forPeriod: record.netPeriodReturn.toFixed(),
        annual: record.netAnnualReturn.toFixed(),
        monthly: record.netMonthlyReturn.toFixed(),
      },
    },
    taxes: {
      iof: {
        base: record.taxableEarnings.toFixed(),
        rate: record.iofRate?.toFixed() ?? null,
        amount: record.iof.toFixed(),
        formula: record.iofRate
          ? taxFormula(record.taxableEarnings, record.iofRate, record.iof)
          : IOF_EXEMPT_FORMULA,
      },
      incomeTax: {
        base: record.incomeTaxBase.toFixed(),
        rate: record.incomeTaxRate?.toFixed() ?? null,
        amount: record.incomeTax.toFixed(),
        formula: record.incomeTaxRate
          ? taxFormula(
              record.incomeTaxBase,
              record.incomeTaxRate,
              record.incomeTax,
            )
          : INCOME_TAX_EXEMPT_FORMULA,
      },
      total: record.totalTaxes.toFixed(),
    },
    custodyFee: record.custodyFee.toFixed(),
  };
}
