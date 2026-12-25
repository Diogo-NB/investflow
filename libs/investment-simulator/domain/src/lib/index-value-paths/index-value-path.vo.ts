import {
  CalendarDate,
  CalendarDateRange,
  Result,
  ValueObject,
} from '@investflow/shared-domain';
import type { CurveInterval } from '../curves/curve-interval.vo';
import type { EEconomicIndex } from '../curves/economic-index.enum';
import type { IndexValue } from '../curves/index-value.vo';
import { IndexValueCoverageError } from './index-value-path.error';

export interface IndexValuePathProps {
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

// The values of one index that a calculation reads: the published ones, then
// those expected after them. The last one holds onwards.
export class IndexValuePath extends ValueObject<IndexValuePath> {
  private readonly intervals: readonly CurveInterval[];

  private constructor(private readonly props: IndexValuePathProps) {
    super();
    this.intervals = [
      ...props.published,
      ...(props.repeated ? [props.repeated] : []),
      ...props.expected,
    ];
  }

  static of(props: IndexValuePathProps): IndexValuePath {
    return new IndexValuePath({ ...props });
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

  // The values up to a date, as intervals; the last one holds until it.
  intervalsUntil(date: CalendarDate): readonly CurveInterval[] {
    const intervals = this.intervals.filter(
      ({ range }) => !range.start.isAfter(date),
    );
    const last = intervals.at(-1);
    return last ? [...intervals.slice(0, -1), last.endingOn(date)] : [];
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

  equals(other: IndexValuePath): boolean {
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
