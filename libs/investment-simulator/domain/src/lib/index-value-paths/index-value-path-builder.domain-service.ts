import { CalendarDate, CalendarDateRange } from '@investflow/shared-domain';
import { CurveInterval } from '../curves/curve-interval.vo';
import type { EEconomicIndex } from '../curves/economic-index.enum';
import { INDEX_VALUE_CONVENTIONS } from '../curves/index-value-convention.domain-service';
import type { ForecastStep } from '../index-forecasts/forecast-step.vo';
import { IndexValuePath } from './index-value-path.vo';

// The part of a Curve that is published. Sorted, with no gaps, and never empty.
export interface PublishedIndexValues {
  readonly index: EEconomicIndex;
  readonly intervals: readonly CurveInterval[];
}

// The part of an IndexForecast that says values. Sorted by date; the market's has
// none before its first survey.
export interface ExpectedIndexSteps {
  readonly index: EEconomicIndex;
  readonly steps: readonly ForecastStep[];
}

// Says which values a calculation reads when they come from two aggregates.
export class IndexValuePathBuilder {
  // Without a forecast, for a user's own curve, nothing is expected after what
  // it declares.
  static build(
    { index, intervals }: PublishedIndexValues,
    forecast: ExpectedIndexSteps | null,
  ): IndexValuePath {
    if (forecast && forecast.index !== index) {
      throw new Error(
        `A forecast of the ${forecast.index} cannot follow the ${index}.`,
      );
    }
    const last = intervals[intervals.length - 1];
    const firstDate = last.range.end.addDays(1);
    const expected = INDEX_VALUE_CONVENTIONS[index].expectedAfter(
      last.range.end,
      forecast?.steps ?? [],
    );
    const isRepeated = expected[0]?.startDate.isAfter(firstDate) ?? false;
    return IndexValuePath.of({
      index,
      published: intervals,
      repeated: isRepeated
        ? CurveInterval.create(
            IndexValuePathBuilder.until(firstDate, expected[0]),
            last.value,
          )
        : null,
      expected: expected.map(({ startDate, value }, i) =>
        CurveInterval.create(
          IndexValuePathBuilder.until(startDate, expected[i + 1]),
          value,
        ),
      ),
    });
  }

  // The last value has no end, and a path holds it whatever its end is.
  private static until(
    start: CalendarDate,
    next: ForecastStep | undefined,
  ): CalendarDateRange {
    return CalendarDateRange.of(start, next?.startDate.addDays(-1) ?? start);
  }
}
