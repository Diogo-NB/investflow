import {
  CalendarDate,
  CalendarDateRange,
  ValueObject,
} from '@investflow/shared-domain';
import { IndexValue } from './index-value.vo';

export class IndexValueInterval extends ValueObject<IndexValueInterval> {
  private constructor(
    readonly range: CalendarDateRange,
    readonly value: IndexValue,
  ) {
    super();
  }

  static create(
    range: CalendarDateRange,
    value: IndexValue,
  ): IndexValueInterval {
    return new IndexValueInterval(range, value);
  }

  endingOn(end: CalendarDate): IndexValueInterval {
    return new IndexValueInterval(
      CalendarDateRange.of(this.range.start, end),
      this.value,
    );
  }

  equals(other: IndexValueInterval): boolean {
    return this.range.equals(other.range) && this.value.equals(other.value);
  }
}
