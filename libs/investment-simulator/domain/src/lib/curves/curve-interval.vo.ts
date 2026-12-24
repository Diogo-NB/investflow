import {
  CalendarDate,
  CalendarDateRange,
  ValueObject,
} from '@investflow/shared-domain';
import { IndexValue } from './index-value.vo';

export class CurveInterval extends ValueObject<CurveInterval> {
  private constructor(
    readonly range: CalendarDateRange,
    readonly value: IndexValue,
  ) {
    super();
  }

  static create(range: CalendarDateRange, value: IndexValue): CurveInterval {
    return new CurveInterval(range, value);
  }

  endingOn(end: CalendarDate): CurveInterval {
    return new CurveInterval(
      CalendarDateRange.of(this.range.start, end),
      this.value,
    );
  }

  startingOn(start: CalendarDate): CurveInterval {
    return new CurveInterval(
      CalendarDateRange.of(start, this.range.end),
      this.value,
    );
  }

  contains(reference: CalendarDate): boolean {
    return this.range.contains(reference);
  }

  equals(other: CurveInterval): boolean {
    return this.range.equals(other.range) && this.value.equals(other.value);
  }
}
