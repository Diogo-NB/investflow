import type { IndexValueInterval } from '../../index-values/models/index-value.types';
import type { EconomicIndex } from '../../offers/models/offer-terms';
import type { ContentOrigin } from '../../offers/models/offer.types';

// From its date on, until the next one, the index is expected to have a value.
export interface ForecastStep {
  // The first day of the month for monthly indexes.
  readonly startDate: string;
  // Decimal fraction in the index's convention, as in IndexValueInterval.
  readonly value: string;
}

export interface ForecastSurvey {
  readonly date: string;
  // The last date surveyed.
  readonly endDate: string;
}

export interface IndexForecastSummary {
  readonly id: string;
  readonly index: EconomicIndex;
  readonly name: string;
  // SYSTEM for the market's, which nobody can change.
  readonly origin: ContentOrigin;
  readonly revision: number;
  readonly stepCount: number;
  // Null on a user's, and on the market's before the first one.
  readonly survey: ForecastSurvey | null;
  // The value of every later date; null without steps.
  readonly lastStep: ForecastStep | null;
}

export interface ExpectedInterval {
  readonly startDate: string;
  // Null for the last one, which has no end.
  readonly endDate: string | null;
  readonly value: string;
}

export interface HeldValue {
  readonly value: string;
  readonly annualEquivalent: string;
}

export interface IndexForecastDetail {
  readonly id: string;
  readonly index: EconomicIndex;
  readonly name: string;
  readonly origin: ContentOrigin;
  readonly revision: number;
  readonly survey: ForecastSurvey | null;
  // Ordered by start date.
  readonly steps: readonly ForecastStep[];
  // What a calculation on this forecast reads now.
  readonly valuesUsed: {
    readonly publishedThrough: string;
    readonly published: readonly IndexValueInterval[];
    // The last published value, over the dates until the next step.
    readonly repeated: IndexValueInterval | null;
    // Empty when nothing is expected; the last published value holds then. The
    // last one ends with the market's survey, and has no end on a user's.
    readonly expected: readonly ExpectedInterval[];
  };
  // The value of every later date, and what it amounts to in a year.
  readonly heldValue: HeldValue;
}

export interface IndexForecastInput {
  readonly index: EconomicIndex;
  readonly name: string;
  readonly steps: readonly ForecastStep[];
}

// Omitted fields keep their value.
export type IndexForecastEdit = Partial<Omit<IndexForecastInput, 'index'>> & {
  readonly revision: number;
};
