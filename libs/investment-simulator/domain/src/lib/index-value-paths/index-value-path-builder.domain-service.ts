import { CalendarDate, CalendarDateRange } from '@investflow/shared-domain';
import { CurveForecast } from '../curves/curve-forecast.vo';
import { CurveInterval } from '../curves/curve-interval.vo';
import type { EEconomicIndex } from '../curves/economic-index.enum';
import type { ForecastStep } from '../user-index-forecasts/forecast-step.vo';
import { IndexValuePath } from './index-value-path.vo';

// The part of a Curve that is published. Sorted, with no gaps, and never empty.
export interface PublishedIndexValues {
  readonly index: EEconomicIndex;
  readonly intervals: readonly CurveInterval[];
}

// The part of a UserIndexForecast that says values. Sorted by date.
export interface ExpectedIndexSteps {
  readonly index: EEconomicIndex;
  readonly steps: readonly ForecastStep[];
}

// Says which values a calculation reads when they come from two aggregates.
export class IndexValuePathBuilder {
  static followingMarket(
    curve: PublishedIndexValues & { readonly forecast: CurveForecast | null },
  ): IndexValuePath {
    return IndexValuePath.of({
      index: curve.index,
      published: curve.intervals,
      repeated: null,
      expected: curve.forecast?.intervals ?? [],
    });
  }

  // A published value decides only its own dates: the step that started by then
  // still holds for the days after them. The market's forecast says otherwise,
  // because a survey renews it.
  static followingUserForecast(
    { index, intervals }: PublishedIndexValues,
    forecast: ExpectedIndexSteps,
  ): IndexValuePath {
    if (forecast.index !== index) {
      throw new Error(
        `A forecast of the ${forecast.index} cannot follow the ${index}.`,
      );
    }
    const last = intervals[intervals.length - 1];
    const firstDate = last.range.end.addDays(1);
    const { steps } = forecast;
    const inForce = steps.findLast(({ startDate }) =>
      startDate.isOnOrBefore(firstDate),
    );
    const later = steps.filter(({ startDate }) => startDate.isAfter(firstDate));
    const expected = [
      ...(inForce ? [{ start: firstDate, value: inForce.value }] : []),
      ...later.map(({ startDate, value }) => ({ start: startDate, value })),
    ];
    return IndexValuePath.of({
      index,
      published: intervals,
      repeated: inForce
        ? null
        : CurveInterval.create(
            CalendarDateRange.of(
              firstDate,
              IndexValuePathBuilder.endBefore(later[0]?.startDate, firstDate),
            ),
            last.value,
          ),
      expected: expected.map(({ start, value }, i) =>
        CurveInterval.create(
          CalendarDateRange.of(
            start,
            IndexValuePathBuilder.endBefore(expected[i + 1]?.start, start),
          ),
          value,
        ),
      ),
    });
  }

  // The last value has no end, and a path holds it whatever its end is.
  private static endBefore(
    next: CalendarDate | undefined,
    start: CalendarDate,
  ): CalendarDate {
    return next?.addDays(-1) ?? start;
  }
}
