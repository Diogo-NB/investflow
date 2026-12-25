import {
  CalendarDate,
  CalendarDateRange,
  Result,
  ValueObject,
} from '@investflow/shared-domain';
import type { CurveInterval } from '../curves/curve-interval.vo';
import type { EEconomicIndex } from '../curves/economic-index.enum';
import { INDEX_VALUE_CONVENTIONS } from '../curves/index-value-convention.domain-service';
import type { IndexValue } from '../curves/index-value.vo';
import { IndexValueCoverageError } from './index-values-used.error';

export interface IndexValuesUsedProps {
  readonly index: EEconomicIndex;
  // Both sorted, with no overlaps. What a user's own curve declares counts as
  // published.
  readonly published: readonly CurveInterval[];
  // The last published value, over the dates until the first expected one; null
  // when no date is left between them, or nothing is expected.
  readonly repeated: CurveInterval | null;
  // After the dates above; empty when nothing is expected.
  readonly expected: readonly CurveInterval[];
}

// A value and the first date it is read on.
export interface IndexValueChange {
  readonly date: CalendarDate;
  readonly value: IndexValue;
}

// The values of one index that a calculation reads: the published ones, then
// those expected after them. The last one holds onwards.
export class IndexValuesUsed extends ValueObject<IndexValuesUsed> {
  private readonly intervals: readonly CurveInterval[];

  private constructor(private readonly props: IndexValuesUsedProps) {
    super();
    this.intervals = [
      ...props.published,
      ...(props.repeated ? [props.repeated] : []),
      ...props.expected,
    ];
  }

  static of(props: IndexValuesUsedProps): IndexValuesUsed {
    return new IndexValuesUsed({ ...props });
  }

  get index(): EEconomicIndex {
    return this.props.index;
  }

  get published(): readonly CurveInterval[] {
    return this.props.published;
  }

  get repeated(): CurveInterval | null {
    return this.props.repeated;
  }

  get expected(): readonly CurveInterval[] {
    return this.props.expected;
  }

  // The value of every date after the last one that has its own.
  get lastValue(): IndexValue {
    return this.intervals[this.intervals.length - 1].value;
  }

  // The last date something is expected for, given the last one surveyed. Null
  // when the last value only goes on: a user's forecast, or a survey that ended
  // before the published values did.
  expectedThrough(surveyEndDate: CalendarDate | null): CalendarDate | null {
    const last = this.expected.at(-1);
    return last && surveyEndDate && !surveyEndDate.isBefore(last.range.start)
      ? surveyEndDate
      : null;
  }

  // The values up to a date, as intervals; the last one holds until it.
  intervalsUntil(date: CalendarDate): readonly CurveInterval[] {
    const intervals = this.intervals.filter(
      ({ range }) => !range.start.isAfter(date),
    );
    const last = intervals.at(-1);
    return last ? [...intervals.slice(0, -1), last.endingOn(date)] : [];
  }

  // The value first read from a date on, and each one that differs from the one
  // before it, so two of them give the same list exactly when every value read is
  // the same. Without a last date, it goes on to the last value.
  changesBetween(
    from: CalendarDate,
    to: CalendarDate | null = null,
  ): readonly IndexValueChange[] {
    const convention = INDEX_VALUE_CONVENTIONS[this.index];
    const last = this.intervals.length - 1;
    const changes: IndexValueChange[] = [];
    for (const [i, { range, value }] of this.intervals.entries()) {
      if (i < last && range.end.isBefore(from)) continue;
      const date = convention.firstDateReadFrom(
        range.start.isBefore(from) ? from : range.start,
      );
      if (to && date.isAfter(to)) break;
      // An interval of days nobody reads gives way to the next one.
      if (changes.at(-1)?.date.equals(date)) changes.pop();
      if (!changes.at(-1)?.value.equals(value)) changes.push({ date, value });
    }
    return changes;
  }

  // What the index was worth over one of its periods: a day of a rate, or a
  // month of a variation.
  valueOver(
    period: CalendarDateRange,
  ): Result<IndexValue, IndexValueCoverageError> {
    const interval = this.findInterval(period.start);
    return interval
      ? Result.ok(interval.value)
      : Result.err(new IndexValueCoverageError([period]));
  }

  // Fails with every period that has no value. Those that follow one another
  // in the list form a single gap, whatever days lie between them.
  checkCoverage(
    periods: readonly CalendarDateRange[],
  ): Result<void, IndexValueCoverageError> {
    const gaps: CalendarDateRange[] = [];
    let openGap: CalendarDateRange | null = null;
    for (const period of periods) {
      if (this.findInterval(period.start)) {
        openGap = null;
        continue;
      }
      if (openGap) gaps.pop();
      openGap = CalendarDateRange.of((openGap ?? period).start, period.end);
      gaps.push(openGap);
    }
    return gaps.length
      ? Result.err(new IndexValueCoverageError(gaps))
      : Result.ok(undefined);
  }

  equals(other: IndexValuesUsed): boolean {
    return (
      this.index === other.index &&
      this.intervals.length === other.intervals.length &&
      this.intervals.every((interval, i) => interval.equals(other.intervals[i]))
    );
  }

  private findInterval(reference: CalendarDate): CurveInterval | undefined {
    const { intervals } = this;
    const last = intervals.at(-1);
    if (last && reference.isAfter(last.range.end)) return last;

    let low = 0;
    let high = intervals.length - 1;
    while (low <= high) {
      const middle = Math.floor((low + high) / 2);
      const interval = intervals[middle];
      if (reference.isBefore(interval.range.start)) high = middle - 1;
      else if (reference.isAfter(interval.range.end)) low = middle + 1;
      else return interval;
    }
    return undefined;
  }
}
