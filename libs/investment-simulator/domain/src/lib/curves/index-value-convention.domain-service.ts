import {
  BusinessDayCalendar,
  CalendarDate,
  CalendarDateRange,
  CalendarMonth,
} from '@investflow/shared-domain';
import Decimal from 'decimal.js';
import type { ForecastStep } from '../user-index-forecasts/forecast-step.vo';
import { InvalidUserIndexForecastError } from '../user-index-forecasts/user-index-forecast.error';
import { CurveForecast } from './curve-forecast.vo';
import { CurveInterval } from './curve-interval.vo';
import { InvalidCurveError } from './curve.error';
import { EEconomicIndex } from './economic-index.enum';
import { IndexValue } from './index-value.vo';

const ONE_TWELFTH = new Decimal(1).dividedBy(12);
// 0.0001%, the precision screens show and a survey's medians have, so a copied
// curve holds the values its owner reads.
const FORECAST_DECIMALS = 6;
// The CDI and the effective SELIC stay 0.10 points below the target SELIC: on
// every business day since 2018-10-01 and 2015-04-30.
const POINTS_BELOW_TARGET_SELIC = new Decimal('0.001');
// Copom meets 8 times a year, and a year of meetings is 52 weeks.
const COPOM_MEETINGS_PER_DAY = 8 / 364;

export interface PublishedCurveValue {
  // Any day of the period the value measures.
  readonly referenceDate: CalendarDate;
  readonly value: IndexValue;
}

// What the market expects over a period: the index's change over a whole month
// or a whole year, or, for a curve of annual rates, the target SELIC in force.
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

  abstract validateStep(
    step: ForecastStep,
  ): InvalidUserIndexForecastError | null;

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

  // What is left of a forecast after the curve's last interval; null when
  // nothing is.
  abstract forecastAfter(
    last: CurveInterval,
    forecast: CurveForecast,
  ): CurveForecast | null;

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

  validateStep({
    startDate,
    value,
  }: ForecastStep): InvalidUserIndexForecastError | null {
    return value.value.lessThan(0)
      ? new InvalidUserIndexForecastError('As taxas não podem ser negativas.', {
          startDate: startDate.toIsoString(),
        })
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

  // Each rate lasts until the next one that differs.
  forecastIntervals(
    medians: readonly SurveyedIndexMedian[],
  ): readonly CurveInterval[] {
    const sorted = [...medians].sort((a, b) =>
      b.period.start.daysUntil(a.period.start),
    );
    const last = sorted.at(-1);
    if (!last) return [];

    const changes = sorted
      .flatMap((median, i) =>
        i === 0
          ? [{ start: median.period.start, target: median.value.value }]
          : this.stepsBetween(sorted[i - 1], median),
      )
      .map(({ start, target }) => ({ start, value: this.rateAt(target) }))
      .filter(
        ({ value }, i, all) => i === 0 || !value.equals(all[i - 1].value),
      );
    return changes.map(({ start, value }, i) =>
      CurveInterval.create(
        CalendarDateRange.of(
          start,
          changes[i + 1]?.start.addDays(-1) ?? last.period.end,
        ),
        value,
      ),
    );
  }

  // The last published rate stays in force until the next change expected, even
  // when another was expected by now. Otherwise every day published after a
  // Copom surprise would change the curve again.
  forecastAfter(
    last: CurveInterval,
    forecast: CurveForecast,
  ): CurveForecast | null {
    const nextChange = forecast.intervals.findIndex(
      ({ range, value }) =>
        range.start.isAfter(last.range.end) && !value.equals(last.value),
    );
    const changes =
      nextChange === -1 ? [] : forecast.intervals.slice(nextChange);
    const firstDay = last.range.end.addDays(1);
    const lastDay =
      changes[0]?.range.start.addDays(-1) ?? forecast.lastInterval.range.end;
    if (lastDay.isBefore(firstDay)) {
      return changes.length > 0
        ? CurveForecast.of(forecast.surveyDate, changes)
        : null;
    }
    return CurveForecast.of(forecast.surveyDate, [
      CurveInterval.create(CalendarDateRange.of(firstDay, lastDay), last.value),
      ...changes,
    ]);
  }

  annualEquivalentOf({ value }: IndexValue): Decimal {
    return value;
  }

  // The later target, reached in one equal step for each Copom meeting from one
  // period to the other. Surveyed meetings follow one another, so only the
  // years after them take more than one. The steps are evenly spaced, not dated
  // as the meetings are.
  private stepsBetween(
    from: SurveyedIndexMedian,
    to: SurveyedIndexMedian,
  ): readonly { readonly start: CalendarDate; readonly target: Decimal }[] {
    const days = from.period.start.daysUntil(to.period.start);
    const steps = Math.max(1, Math.round(days * COPOM_MEETINGS_PER_DAY));
    const change = to.value.value.minus(from.value.value);
    return Array.from({ length: steps }, (_, i) => i + 1).map((step) => ({
      start: BusinessDayCalendar.businessDayOnOrAfter(
        from.period.start.addDays(Math.round((days * step) / steps)),
      ),
      target: from.value.value.plus(change.times(step).dividedBy(steps)),
    }));
  }

  private rateAt(targetSelic: Decimal): IndexValue {
    return IndexValue.of(
      Decimal.max(
        targetSelic.minus(POINTS_BELOW_TARGET_SELIC),
        0,
      ).toDecimalPlaces(FORECAST_DECIMALS),
    );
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

  validateStep({
    startDate,
  }: ForecastStep): InvalidUserIndexForecastError | null {
    return startDate.isFirstDayOfMonth
      ? null
      : new InvalidUserIndexForecastError(
          'As mudanças mensais devem começar no primeiro dia do mês.',
          { startDate: startDate.toIsoString() },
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
              .toDecimalPlaces(FORECAST_DECIMALS),
          ),
        );
        return year.contains(lastMonth.period.end)
          ? year.startingOn(lastMonth.period.end.addDays(1))
          : year;
      }),
    ];
  }

  // Each month published replaces only itself.
  forecastAfter(
    last: CurveInterval,
    forecast: CurveForecast,
  ): CurveForecast | null {
    return forecast.startingAfter(last.range.end);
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
