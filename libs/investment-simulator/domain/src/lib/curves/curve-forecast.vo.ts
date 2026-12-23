import { CalendarDate, ValueObject } from '@investflow/shared-domain';
import { CurveInterval } from './curve-interval.vo';

// What the market expected, on the survey date, for the dates after a curve's
// last interval.
export class CurveForecast extends ValueObject<CurveForecast> {
  private constructor(
    readonly surveyDate: CalendarDate,
    // Sorted, with no gaps, and never empty.
    readonly intervals: readonly CurveInterval[],
  ) {
    super();
  }

  static of(
    surveyDate: CalendarDate,
    intervals: readonly CurveInterval[],
  ): CurveForecast {
    return new CurveForecast(surveyDate, [...intervals]);
  }

  get firstInterval(): CurveInterval {
    return this.intervals[0];
  }

  get lastInterval(): CurveInterval {
    return this.intervals[this.intervals.length - 1];
  }

  // Null when nothing is forecast after the date.
  startingAfter(date: CalendarDate): CurveForecast | null {
    const intervals = this.intervals
      .filter(({ range }) => range.end.isAfter(date))
      .map((interval) =>
        interval.range.start.isAfter(date)
          ? interval
          : interval.startingOn(date.addDays(1)),
      );
    return intervals.length > 0
      ? new CurveForecast(this.surveyDate, intervals)
      : null;
  }

  equals(other: CurveForecast): boolean {
    return (
      this.surveyDate.equals(other.surveyDate) &&
      this.intervals.length === other.intervals.length &&
      this.intervals.every((interval, i) => interval.equals(other.intervals[i]))
    );
  }
}
