import {
  BusinessDayCalendar,
  CalendarDate,
  CalendarDateRange,
  CalendarMonth,
} from '@investflow/shared-domain';
import Decimal from 'decimal.js';
import { CurveInterval } from './curve-interval.vo';
import { InvalidCurveError } from './curve.error';
import { EEconomicIndex } from './economic-index.enum';
import { IndexValue } from './index-value.vo';

const ONE_TWELFTH = new Decimal(1).dividedBy(12);
// 0.0001%, the precision screens show and a survey's medians have, so a copied
// curve holds the values its owner reads.
const MONTHLY_FORECAST_DECIMALS = 6;

export interface PublishedCurveValue {
  // Any day of the period the value measures.
  readonly referenceDate: CalendarDate;
  readonly value: IndexValue;
}

// What the market expects of an index over a whole month or a whole year.
export interface SurveyedIndexMedian {
  readonly period: CalendarDateRange;
  readonly value: IndexValue;
}

// What a value of an index means, and so which period it covers. Everything a
// curve does differently from one index to another is here.
export abstract class IndexValueConvention {
  // Whether a value is a rate in force, and not a change that happened.
  abstract readonly isAnnualRate: boolean;

  abstract validateInterval(interval: CurveInterval): InvalidCurveError | null;

  // From the first to the last date that needs a value and has none.
  abstract missingBetween(
    previous: CurveInterval,
    next: CurveInterval,
  ): CalendarDateRange | null;

  // What replaces a curve's last interval when a value is published after its
  // end: that interval extended by an equal value, or followed by a new one.
  abstract continueInterval(
    last: CurveInterval,
    published: PublishedCurveValue,
  ): readonly CurveInterval[];

  // The curve's values that a survey's medians stand for; empty when they say
  // nothing about them.
  abstract forecastIntervals(
    medians: readonly SurveyedIndexMedian[],
  ): readonly CurveInterval[];

  // What a value amounts to if it lasts a whole year.
  abstract annualEquivalentOf(value: IndexValue): Decimal;
}

// An effective annual rate, base 252, in force on each business day.
export class AnnualRateConvention extends IndexValueConvention {
  readonly isAnnualRate = true;

  validateInterval({ value }: CurveInterval): InvalidCurveError | null {
    return value.value.lessThan(0)
      ? new InvalidCurveError('As taxas não podem ser negativas.')
      : null;
  }

  // Business days are the only days a calculation reads.
  missingBetween(
    previous: CurveInterval,
    next: CurveInterval,
  ): CalendarDateRange | null {
    let first = previous.range.end.addDays(1);
    while (
      first.isBefore(next.range.start) &&
      !BusinessDayCalendar.isBusinessDay(first)
    ) {
      first = first.addDays(1);
    }
    if (!first.isBefore(next.range.start)) return null;

    let last = next.range.start.addDays(-1);
    while (!BusinessDayCalendar.isBusinessDay(last)) last = last.addDays(-1);
    return CalendarDateRange.of(first, last);
  }

  // A rate stays in force until another is published, so the days between with
  // nothing published keep it.
  continueInterval(
    last: CurveInterval,
    { referenceDate, value }: PublishedCurveValue,
  ): readonly CurveInterval[] {
    if (value.equals(last.value)) return [last.endingOn(referenceDate)];
    return [
      last.endingOn(referenceDate.addDays(-1)),
      CurveInterval.create(
        CalendarDateRange.of(referenceDate, referenceDate),
        value,
      ),
    ];
  }

  // No survey asks for the CDI or the effective SELIC.
  forecastIntervals(): readonly CurveInterval[] {
    return [];
  }

  annualEquivalentOf({ value }: IndexValue): Decimal {
    return value;
  }
}

// The change over each calendar month, which can be negative.
export class MonthlyVariationConvention extends IndexValueConvention {
  readonly isAnnualRate = false;

  validateInterval({ range }: CurveInterval): InvalidCurveError | null {
    return range.start.isFirstDayOfMonth && range.end.isLastDayOfMonth
      ? null
      : new InvalidCurveError(
          'Intervalos mensais devem cobrir meses completos.',
        );
  }

  missingBetween(
    previous: CurveInterval,
    next: CurveInterval,
  ): CalendarDateRange | null {
    const dayAfter = previous.range.end.addDays(1);
    return dayAfter.isBefore(next.range.start)
      ? CalendarDateRange.of(dayAfter, next.range.start.addDays(-1))
      : null;
  }

  // A month with nothing published stays missing: the variation of the month
  // before is not its own.
  continueInterval(
    last: CurveInterval,
    { referenceDate, value }: PublishedCurveValue,
  ): readonly CurveInterval[] {
    const month = CurveInterval.create(
      CalendarMonth.containing(referenceDate).days,
      value,
    );
    return value.equals(last.value) && !this.missingBetween(last, month)
      ? [last.endingOn(month.range.end)]
      : [last, month];
  }

  // Each month surveyed on its own, then the years, whose median is spread
  // evenly over their remaining months.
  forecastIntervals(
    medians: readonly SurveyedIndexMedian[],
  ): readonly CurveInterval[] {
    const sorted = [...medians].sort((a, b) =>
      b.period.start.daysUntil(a.period.start),
    );
    const months = sorted.filter(({ period }) =>
      CalendarMonth.containing(period.start).days.equals(period),
    );
    const lastMonth = months.at(-1);
    if (!lastMonth) return [];

    const yearsAfter = sorted.filter(
      (median) =>
        !months.includes(median) &&
        median.period.end.isAfter(lastMonth.period.end),
    );
    return [
      ...months.map(({ period, value }) => CurveInterval.create(period, value)),
      ...yearsAfter.map(({ period, value }) => {
        const year = CurveInterval.create(
          period,
          IndexValue.of(
            value.value
              .plus(1)
              .pow(ONE_TWELFTH)
              .minus(1)
              .toDecimalPlaces(MONTHLY_FORECAST_DECIMALS),
          ),
        );
        return year.contains(lastMonth.period.end)
          ? year.startingOn(lastMonth.period.end.addDays(1))
          : year;
      }),
    ];
  }

  annualEquivalentOf({ value }: IndexValue): Decimal {
    return value.plus(1).pow(12).minus(1);
  }
}

const annualRate = new AnnualRateConvention();

export const INDEX_VALUE_CONVENTIONS: Readonly<
  Record<EEconomicIndex, IndexValueConvention>
> = {
  [EEconomicIndex.CDI]: annualRate,
  [EEconomicIndex.SELIC]: annualRate,
  [EEconomicIndex.IPCA]: new MonthlyVariationConvention(),
};
