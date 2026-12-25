import { CalendarDate, CalendarDateRange } from '@investflow/shared-domain';
import { CurveInterval } from '../curves/curve-interval.vo';
import type { EEconomicIndex } from '../curves/economic-index.enum';
import { INDEX_VALUE_CONVENTIONS } from '../curves/index-value-convention.domain-service';
import type { ForecastStep } from '../index-forecasts/forecast-step.vo';
import type { AppliedSurvey } from '../index-forecasts/index-forecast.aggregate';
import { IndexValuePath } from './index-value-path.vo';

// The part of a Curve that is published. Sorted, with no gaps, and never empty.
export interface PublishedIndexValues {
  readonly index: EEconomicIndex;
  readonly intervals: readonly CurveInterval[];
}

// The part of an IndexForecast that says values. Steps are sorted by date.
export interface ExpectedIndexSteps {
  readonly ownerId: string | null;
  readonly index: EEconomicIndex;
  readonly survey: AppliedSurvey | null;
  readonly steps: readonly ForecastStep[];
}

// Says which values a calculation reads when they come from two aggregates.
export class IndexValuePathBuilder {
  // Without a forecast, for a user's own curve, nothing is expected after what
  // it declares.
  static build(
    curve: PublishedIndexValues,
    forecast: ExpectedIndexSteps | null,
  ): IndexValuePath {
    if (!forecast) {
      return IndexValuePath.of({
        index: curve.index,
        published: curve.intervals,
        repeated: null,
        expected: [],
      });
    }
    return forecast.ownerId === null
      ? IndexValuePathBuilder.followingMarket(curve, forecast)
      : IndexValuePathBuilder.followingForecast(curve, forecast);
  }

  // The published rate stays in force until the next change surveyed. A survey
  // that ended says nothing.
  private static followingMarket(
    curve: PublishedIndexValues,
    { ownerId, index, survey, steps }: ExpectedIndexSteps,
  ): IndexValuePath {
    const { end } = curve.intervals[curve.intervals.length - 1].range;
    const isRunning = survey?.endDate.isAfter(end) ?? false;
    const isRate = INDEX_VALUE_CONVENTIONS[index].isAnnualRate;
    return IndexValuePathBuilder.followingForecast(curve, {
      ownerId,
      index,
      survey,
      steps: isRunning
        ? steps.filter(({ startDate }) => !isRate || startDate.isAfter(end))
        : [],
    });
  }

  // A published value decides only its own dates: the step that started by then
  // still holds for the days after them.
  private static followingForecast(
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
