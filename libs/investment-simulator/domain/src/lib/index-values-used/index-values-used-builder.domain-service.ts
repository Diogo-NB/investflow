import { CalendarDate, CalendarDateRange } from '@investflow/shared-domain';
import { IndexValueInterval } from '../index-histories/index-value-interval.vo';
import type { EEconomicIndex } from '../index-histories/economic-index.enum';
import { INDEX_VALUE_CONVENTIONS } from '../index-histories/index-value-convention.domain-service';
import type { ForecastStep } from '../index-forecasts/forecast-step.vo';
import { IndexValuesUsed } from './index-values-used.vo';

// What an IndexHistory says, now or up to an earlier date. Sorted, with no gaps,
// and never empty.
export interface PublishedIndexIntervals {
  readonly index: EEconomicIndex;
  readonly intervals: readonly IndexValueInterval[];
}

// The part of an IndexForecast that says values. Sorted by date; the market's has
// none before its first survey.
export interface ExpectedIndexSteps {
  readonly index: EEconomicIndex;
  readonly steps: readonly ForecastStep[];
}

// Says which values a calculation reads when they come from two aggregates.
export class IndexValuesUsedBuilder {
  static build(
    { index, intervals }: PublishedIndexIntervals,
    forecast: ExpectedIndexSteps,
  ): IndexValuesUsed {
    if (forecast.index !== index) {
      throw new Error(
        `A forecast of the ${forecast.index} cannot follow the ${index}.`,
      );
    }
    const last = intervals[intervals.length - 1];
    const firstDate = last.range.end.addDays(1);
    const expected = INDEX_VALUE_CONVENTIONS[index].expectedAfter(
      last.range.end,
      forecast.steps,
    );
    const isRepeated = expected[0]?.startDate.isAfter(firstDate) ?? false;
    return IndexValuesUsed.of({
      index,
      published: intervals,
      repeated: isRepeated
        ? IndexValueInterval.create(
            IndexValuesUsedBuilder.until(firstDate, expected[0]),
            last.value,
          )
        : null,
      expected: expected.map(({ startDate, value }, i) =>
        IndexValueInterval.create(
          IndexValuesUsedBuilder.until(startDate, expected[i + 1]),
          value,
        ),
      ),
    });
  }

  // The last value has no end, and is held whatever its end is.
  private static until(
    start: CalendarDate,
    next: ForecastStep | undefined,
  ): CalendarDateRange {
    return CalendarDateRange.of(start, next?.startDate.addDays(-1) ?? start);
  }
}
