import type { CurveInterval } from '../../curves/models/curve.types';
import type { EconomicIndex } from '../../offers/models/offer-terms';

// From its date on, until the next one, the index is expected to have a value.
export interface ForecastStep {
  // The first day of the month for monthly indexes.
  readonly startDate: string;
  // Decimal fraction in the index's convention, as in CurveInterval.
  readonly value: string;
}

export interface UserIndexForecastSummary {
  readonly id: string;
  readonly index: EconomicIndex;
  readonly name: string;
  readonly revision: number;
  readonly stepCount: number;
  // The value of every later date.
  readonly lastStep: ForecastStep;
}

export interface ExpectedInterval {
  readonly startDate: string;
  // Null for the last one, which has no end.
  readonly endDate: string | null;
  readonly value: string;
}

export interface UserIndexForecastDetail {
  readonly id: string;
  readonly index: EconomicIndex;
  readonly name: string;
  readonly revision: number;
  // Ordered by start date.
  readonly steps: readonly ForecastStep[];
  // What a calculation on this forecast reads now.
  readonly valuesUsed: {
    readonly publishedThrough: string;
    readonly published: readonly CurveInterval[];
    // The last published value, over the dates until the first step.
    readonly repeated: CurveInterval | null;
    readonly expected: readonly ExpectedInterval[];
  };
}

export interface UserIndexForecastInput {
  readonly index: EconomicIndex;
  readonly name: string;
  readonly steps: readonly ForecastStep[];
}

// Omitted fields keep their value.
export type UserIndexForecastEdit = Partial<
  Omit<UserIndexForecastInput, 'index'>
> & { readonly revision: number };
