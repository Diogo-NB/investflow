import type {
  EconomicIndex,
  RedemptionKind,
  RemunerationKind,
  RemunerationTerms,
  TitleType,
} from '../../offers/models/offer-terms';
import type { MarketForecast } from '../../curves/models/curve.types';
import type {
  ContentOrigin,
  OfferSummary,
} from '../../offers/models/offer.types';

// CATALOG offers are listed in Ofertas; a SIMULATION offer holds one
// simulation's own terms.
export type OfferScope = 'CATALOG' | 'SIMULATION';

export type CalculationStatus = 'PENDING' | 'CALCULATED' | 'INVALID' | 'FAILED';

export type CalculationCauseKind =
  | 'CREATED'
  | 'SIMULATION_EDITED'
  | 'METHODOLOGY_CHANGED'
  | 'RETRY_REQUESTED'
  | 'PREMISES_CHANGED';

export interface SimulationCalculation {
  readonly status: CalculationStatus;
  readonly changedAt: string;
  // Why the calculation was last queued.
  readonly cause: {
    readonly kind: CalculationCauseKind;
  };
  // Only for INVALID: the stable error code and its details.
  readonly reason: {
    readonly code: string;
    readonly metadata: Readonly<Record<string, unknown>>;
  } | null;
}

// Terms come from the offer the simulation uses.
export interface SimulationListItem {
  readonly id: string;
  readonly offerName: string | null;
  readonly offerScope: OfferScope;
  readonly principal: string;
  readonly investmentDate: string;
  readonly maturityDate: string;
  readonly titleType: TitleType;
  readonly issuerName: string | null;
  readonly remunerationTerms: RemunerationTerms;
  // Both null for fixed rates; otherwise one of them.
  readonly curve: {
    readonly name: string;
    readonly deleted: boolean;
  } | null;
  readonly forecast: {
    readonly name: string;
    readonly origin: ContentOrigin;
    readonly deleted: boolean;
  } | null;
  readonly calculationStatus: CalculationStatus;
  // Calculated from the current premises with nothing queued, so the result
  // shown is final.
  readonly isSettled: boolean;
  // The last successful calculation; null until the first one.
  readonly result: {
    readonly calculatedAt: string;
    readonly netBalance: string;
    readonly netAnnualReturn: string;
  } | null;
}

export interface CurveOption {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly origin: ContentOrigin;
  // Null unless the curve has the published values of its index.
  readonly marketForecast: MarketForecast | null;
  readonly coverage: { readonly startDate: string; readonly endDate: string };
}

export interface ForecastOption {
  readonly id: string;
  readonly name: string;
  // SYSTEM for the market's.
  readonly origin: ContentOrigin;
}

export interface RemunerationOption {
  readonly kind: RemunerationKind;
  readonly index: EconomicIndex | null;
  // Visible curves of this kind's index.
  readonly curves: readonly CurveOption[];
  // The forecasts of it, the market's first.
  readonly forecasts: readonly ForecastOption[];
}

export interface IofDailyRate {
  readonly calendarDay: number;
  readonly rate: string;
}

export interface IncomeTaxBracket {
  readonly fromCalendarDays: number;
  // Null for the open last bracket.
  readonly upToCalendarDays: number | null;
  readonly rate: string;
}

export interface TaxRules {
  readonly iof: {
    readonly exemptFromCalendarDays: number;
    readonly dailyRates: readonly IofDailyRate[];
  };
  readonly incomeTax: { readonly brackets: readonly IncomeTaxBracket[] };
}

// REGRESSIVE follows the brackets. The flat rate applies to investments from the
// date on; earlier ones are exempt.
export type TitleTypeIncomeTax =
  | { readonly kind: 'REGRESSIVE' }
  | {
      readonly kind: 'FLAT_FROM_INVESTMENT_DATE';
      readonly rate: string;
      readonly taxedFromInvestmentDate: string;
    };

export interface CustodyFeeRule {
  readonly annualRate: string;
  readonly exemptBalance: string;
}

export interface TitleTypeOption {
  readonly titleType: TitleType;
  readonly incomeTax: TitleTypeIncomeTax;
  // Null without a minimum.
  readonly minimumTermMonths: number | null;
  // For the remunerations a price index updates.
  readonly minimumTermMonthsWithPriceIndex: number | null;
  // Those the title is sold with.
  readonly remunerations: readonly {
    readonly kind: RemunerationKind;
    // The day of the month it always matures on; null for any day.
    readonly maturityDay: number | null;
    // A yearly share of the balance above the exempt one; null for none.
    readonly custodyFee: CustodyFeeRule | null;
  }[];
  readonly redemptionKinds: readonly RedemptionKind[];
  // When true, a maturity that is not a business day is paid on the next one.
  readonly canMatureOnNonBusinessDay: boolean;
  // The title's only issuer; null when several issue it.
  readonly fixedIssuerName: string | null;
}

export interface SimulationOptions {
  readonly titleTypes: readonly TitleTypeOption[];
  readonly remunerations: readonly RemunerationOption[];
  readonly offers: readonly OfferSummary[];
  readonly taxRules: TaxRules;
}

// Decimal fractions: 0.1028 is 10.28%.
export interface RateOfReturn {
  readonly forPeriod: string;
  // Over 252 business days a year.
  readonly annual: string;
  // The equivalent constant monthly rate, not any calendar month's earnings.
  readonly monthly: string;
}

// What the investor has at maturity on one basis, gross or net of taxes and the
// custody fee.
export interface MaturityOutcome {
  readonly finalBalance: string;
  readonly earnings: string;
  readonly rateOfReturn: RateOfReturn;
}

export interface Tax {
  readonly base: string;
  readonly rate: string | null;
  readonly amount: string;
  // The calculation written out by the API, shown as is.
  readonly formula: string;
}

export interface CalculationTaxes {
  // rate is null when the term is exempt from IOF.
  readonly iof: Tax;
  // rate is null when the investment is exempt from income tax.
  readonly incomeTax: Tax;
  readonly total: string;
}

export interface InvestmentTerm {
  readonly investmentDate: string;
  readonly maturityDate: string;
  // Maturity, or the next business day when it is not one.
  readonly paymentDate: string;
  // Interest and returns count business days; taxes count calendar days.
  readonly businessDays: number;
  readonly calendarDays: number;
}

export interface SimulationResult {
  readonly calculatedAt: string;
  readonly principal: string;
  // The period calculated, which later edits may have changed.
  readonly term: InvestmentTerm;
  readonly gross: MaturityOutcome;
  readonly net: MaturityOutcome;
  // Why gross and net differ.
  readonly taxes: CalculationTaxes;
  // Zero for the titles that pay none.
  readonly custodyFee: string;
}

export interface Investment {
  readonly principal: string;
  readonly investmentDate: string;
  // Both null for fixed rates; otherwise one of them.
  readonly curveId: string | null;
  readonly forecastId: string | null;
}

export type WorkspaceOffer = OfferSummary & {
  readonly deleted: boolean;
};

export type SimulationOffer = WorkspaceOffer & {
  readonly scope: OfferScope;
  readonly basedOn: WorkspaceOffer | null;
};

export interface PriceIndexUpdate {
  readonly index: EconomicIndex;
  // The last day of a month that is shorter.
  readonly dayOfMonth: number;
  // How many months before the update is the index it uses.
  readonly indexLagMonths: 1 | 2;
}

export interface SimulationWorkspace {
  readonly simulation: {
    readonly id: string;
    readonly revision: number;
    readonly investment: Investment;
  };
  // Also when deleted, so the screen can ask for another one. With the
  // simulation's own terms, basedOn is the offer they came from (also when
  // deleted), or null when they were typed from scratch.
  readonly offer: SimulationOffer;
  readonly curve: {
    readonly id: string;
    readonly name: string;
    readonly deleted: boolean;
    // The curve's last declared date.
    readonly lastIntervalEnd: string;
    // The first date read, until the current maturity, that only holds its last
    // value; null when none does.
    readonly heldFrom: string | null;
  } | null;
  readonly forecast: {
    readonly id: string;
    readonly name: string;
    readonly origin: ContentOrigin;
    readonly deleted: boolean;
    // Null on a user's, and on the market's before the first survey.
    readonly surveyDate: string | null;
    // The day after the last published value; null when the current terms
    // read nothing from it.
    readonly usedFrom: string | null;
    // As a curve's.
    readonly heldFrom: string | null;
  } | null;
  // When a price index corrects the balance; null for other remunerations.
  readonly priceIndexUpdate: PriceIndexUpdate | null;
  // The custody fee of the current terms; null for a title without one.
  readonly custodyFeeRule: CustodyFeeRule | null;
  readonly calculation: SimulationCalculation;
  // Calculated from the current premises with nothing queued, so the result
  // shown is final. The premises are the simulation, its offer, the
  // values of its index, and the rules of its calculation.
  readonly isSettled: boolean;
  // From the current dates on today's UTC date, in any status; null without
  // an offer or when maturity precedes the investment date.
  readonly remainingTerm: RemainingTerm | null;
  // The last successful calculation; null until the first one.
  readonly result: SimulationResult | null;
}

// Where a simulation stands among those compared, by net annual return.
export interface ComparisonStanding {
  // Ties share a position, and the next one skips: 1, 1, 3.
  readonly position: number;
  readonly isLeader: boolean;
  // Decimal fractions: the leader's net annual return minus this one's.
  readonly netAnnualReturnGap: string;
  // The leader's net final balance minus this one's; null unless the amounts
  // are comparable.
  readonly netBalanceGap: string | null;
}

export interface ComparedSimulation extends SimulationWorkspace {
  // Ranked from the last successful result, current or not; null without one.
  readonly standing: ComparisonStanding | null;
}

export interface SimulationComparison {
  // Every simulation is settled, so the ranking is final.
  readonly isSettled: boolean;
  // Same principal, investment date, and payment date across ranked results.
  readonly areAmountsComparable: boolean;
  // In the requested order.
  readonly simulations: readonly ComparedSimulation[];
}

// NOT_STARTED counts the whole term from the investment date; MATURED has no
// term left.
export interface RemainingTerm {
  readonly phase: 'NOT_STARTED' | 'RUNNING' | 'MATURED';
  readonly calendarDays: number;
  readonly years: number;
  readonly months: number;
  readonly days: number;
}

export interface MonthlyBalance {
  // "YYYY-MM"
  readonly month: string;
  readonly businessDays: number;
  readonly monthGrossEarnings: string;
  // As of the month's last business day.
  readonly accumulatedGrossEarnings: string;
  readonly closingGrossBalance: string;
}

export interface SimulationInput {
  readonly offerId: string;
  readonly investment: Investment;
}
