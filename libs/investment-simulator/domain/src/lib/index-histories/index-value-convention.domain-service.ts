import {
  BusinessDayCalendar,
  CalendarDate,
  CalendarDateRange,
  CalendarMonth,
  Result,
} from '@investflow/shared-domain';
import Decimal from 'decimal.js';
import { ForecastStep } from '../index-forecasts/forecast-step.vo';
import { InvalidIndexForecastError } from '../index-forecasts/index-forecast.error';
import { IndexValueInterval } from './index-value-interval.vo';
import {
  IndexHistoryGapError,
  InvalidIndexHistoryError,
} from './index-history.error';
import { EEconomicIndex } from './economic-index.enum';
import { IndexValue } from './index-value.vo';

const ONE_TWELFTH = new Decimal(1).dividedBy(12);
// 0.0001%, the precision screens show and a survey's medians have, so a forecast
// copied from the market's holds the values its owner reads.
const FORECAST_DECIMALS = 6;
// The CDI and the effective SELIC stay 0.10 points below the target SELIC: on
// every business day since 2018-10-01 and 2015-04-30.
const POINTS_BELOW_TARGET_SELIC = new Decimal('0.001');
// Copom meets 8 times a year, and a year of meetings is 52 weeks.
const COPOM_MEETINGS_PER_DAY = 8 / 364;

export interface PublishedIndexValue {
  // Any day of the period the value measures.
  readonly referenceDate: CalendarDate;
  readonly value: IndexValue;
}

// What the market expects over a period: the index's change over a whole month
// or a whole year, or, for an annual rate, the target SELIC in force.
export interface SurveyedIndexMedian {
  readonly period: CalendarDateRange;
  readonly value: IndexValue;
}

// What a survey says of an index: its steps, sorted by date, and the last date
// it covers.
export interface SurveyedForecast {
  readonly steps: readonly ForecastStep[];
  readonly endDate: CalendarDate;
}

// What a value of an index means, and so which period it covers. Everything that
// differs from one index to another is here.
export abstract class IndexValueConvention {
  // Whether a value is a rate in force, and not a change that happened.
  abstract readonly isAnnualRate: boolean;

  abstract validateStep(step: ForecastStep): InvalidIndexForecastError | null;

  // What replaces the last interval when a value is published after its end:
  // that interval extended by an equal value, or followed by a new one.
  abstract continueInterval(
    last: IndexValueInterval,
    published: PublishedIndexValue,
  ): Result<
    readonly IndexValueInterval[],
    InvalidIndexHistoryError | IndexHistoryGapError
  >;

  // What a survey's medians say of the index; null when they say nothing.
  abstract forecastFrom(
    medians: readonly SurveyedIndexMedian[],
  ): SurveyedForecast | null;

  // The steps of a forecast, sorted by date, that say the values after the last
  // published date. Until the first of them, the last published value holds.
  abstract expectedAfter(
    lastPublishedDate: CalendarDate,
    steps: readonly ForecastStep[],
  ): readonly ForecastStep[];

  // The first date from this one on whose value a calculation reads.
  abstract firstDateReadFrom(date: CalendarDate): CalendarDate;

  // What a value amounts to if it lasts a whole year.
  abstract annualEquivalentOf(value: IndexValue): Decimal;
}

// An effective annual rate, base 252, in force on each business day.
export class AnnualRateConvention extends IndexValueConvention {
  readonly isAnnualRate = true;

  validateStep({
    startDate,
    value,
  }: ForecastStep): InvalidIndexForecastError | null {
    return value.value.lessThan(0)
      ? new InvalidIndexForecastError('As taxas não podem ser negativas.', {
          startDate: startDate.toIsoString(),
        })
      : null;
  }

  // A rate stays in force until another is published, so the days between with
  // nothing published keep it.
  continueInterval(
    last: IndexValueInterval,
    { referenceDate, value }: PublishedIndexValue,
  ): Result<readonly IndexValueInterval[], InvalidIndexHistoryError> {
    if (value.value.lessThan(0)) {
      return Result.err(
        new InvalidIndexHistoryError('As taxas não podem ser negativas.'),
      );
    }
    if (value.equals(last.value)) {
      return Result.ok([last.endingOn(referenceDate)]);
    }
    return Result.ok([
      last.endingOn(referenceDate.addDays(-1)),
      IndexValueInterval.create(
        CalendarDateRange.of(referenceDate, referenceDate),
        value,
      ),
    ]);
  }

  // Each rate lasts until the next one that differs.
  forecastFrom(
    medians: readonly SurveyedIndexMedian[],
  ): SurveyedForecast | null {
    const sorted = [...medians].sort((a, b) =>
      b.period.start.daysUntil(a.period.start),
    );
    const last = sorted.at(-1);
    if (!last) return null;

    const steps = sorted
      .flatMap((median, i) =>
        i === 0
          ? [{ start: median.period.start, target: median.value.value }]
          : this.stepsBetween(sorted[i - 1], median),
      )
      .map(({ start, target }) => ForecastStep.of(start, this.rateAt(target)))
      .filter(
        ({ value }, i, all) => i === 0 || !value.equals(all[i - 1].value),
      );
    return { steps, endDate: last.period.end };
  }

  // A published rate stays in force until a change, so a step that already
  // started decides nothing while another is still to come. With none to come,
  // the last one is what the forecast expects from then on.
  expectedAfter(
    lastPublishedDate: CalendarDate,
    steps: readonly ForecastStep[],
  ): readonly ForecastStep[] {
    const toCome = steps.filter(({ startDate }) =>
      startDate.isAfter(lastPublishedDate),
    );
    const last = steps.at(-1);
    return toCome.length || !last
      ? toCome
      : [ForecastStep.of(lastPublishedDate.addDays(1), last.value)];
  }

  firstDateReadFrom(date: CalendarDate): CalendarDate {
    return BusinessDayCalendar.businessDayOnOrAfter(date);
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

  validateStep({ startDate }: ForecastStep): InvalidIndexForecastError | null {
    return startDate.isFirstDayOfMonth
      ? null
      : new InvalidIndexForecastError(
          'As mudanças mensais devem começar no primeiro dia do mês.',
          { startDate: startDate.toIsoString() },
        );
  }

  // A month with nothing published is missing: the variation of the month before
  // is not its own.
  continueInterval(
    last: IndexValueInterval,
    { referenceDate, value }: PublishedIndexValue,
  ): Result<readonly IndexValueInterval[], IndexHistoryGapError> {
    const month = CalendarMonth.containing(referenceDate).days;
    const nextStart = last.range.end.addDays(1);
    if (nextStart.isBefore(month.start)) {
      return Result.err(
        new IndexHistoryGapError(nextStart, month.start.addDays(-1)),
      );
    }
    return Result.ok(
      value.equals(last.value)
        ? [last.endingOn(month.end)]
        : [last, IndexValueInterval.create(month, value)],
    );
  }

  // Each month surveyed on its own, then the years, whose median is spread
  // evenly over their remaining months.
  forecastFrom(
    medians: readonly SurveyedIndexMedian[],
  ): SurveyedForecast | null {
    const sorted = [...medians].sort((a, b) =>
      b.period.start.daysUntil(a.period.start),
    );
    const months = sorted.filter(({ period }) =>
      CalendarMonth.containing(period.start).days.equals(period),
    );
    const lastMonth = months.at(-1);
    if (!lastMonth) return null;

    const yearsAfter = sorted.filter(
      (median) =>
        !months.includes(median) &&
        median.period.end.isAfter(lastMonth.period.end),
    );
    const firstDayAfterMonths = lastMonth.period.end.addDays(1);
    return {
      steps: [
        ...months.map(({ period, value }) =>
          ForecastStep.of(period.start, value),
        ),
        ...yearsAfter.map(({ period, value }) =>
          ForecastStep.of(
            period.start.isBefore(firstDayAfterMonths)
              ? firstDayAfterMonths
              : period.start,
            IndexValue.of(
              value.value
                .plus(1)
                .pow(ONE_TWELFTH)
                .minus(1)
                .toDecimalPlaces(FORECAST_DECIMALS),
            ),
          ),
        ),
      ],
      endDate: (yearsAfter.at(-1) ?? lastMonth).period.end,
    };
  }

  // A published variation is only of its own month, so the step in force goes on
  // after it.
  expectedAfter(
    lastPublishedDate: CalendarDate,
    steps: readonly ForecastStep[],
  ): readonly ForecastStep[] {
    const firstDate = lastPublishedDate.addDays(1);
    const inForce = steps.findLast(({ startDate }) =>
      startDate.isOnOrBefore(firstDate),
    );
    return [
      ...(inForce ? [ForecastStep.of(firstDate, inForce.value)] : []),
      ...steps.filter(({ startDate }) => startDate.isAfter(firstDate)),
    ];
  }

  // Every period read is a whole month, and so is every interval.
  firstDateReadFrom(date: CalendarDate): CalendarDate {
    return date;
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

// The index whose market forecast takes the survey that another's took. The market
// is asked for the target SELIC and never for the CDI, which stays as far below
// it as the effective SELIC does. At most one follows each, because a transaction
// changes one forecast.
export const INDEX_FOLLOWING_SURVEY_OF: Readonly<
  Record<EEconomicIndex, EEconomicIndex | null>
> = {
  [EEconomicIndex.CDI]: null,
  [EEconomicIndex.SELIC]: EEconomicIndex.CDI,
  [EEconomicIndex.IPCA]: null,
};
