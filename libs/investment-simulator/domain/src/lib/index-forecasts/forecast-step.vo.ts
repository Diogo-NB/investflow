import { CalendarDate, ValueObject } from '@investflow/shared-domain';
import type { IndexValue } from '../index-histories/index-value.vo';

// From this date on, the index is expected to have this value.
export class ForecastStep extends ValueObject<ForecastStep> {
  private constructor(
    readonly startDate: CalendarDate,
    readonly value: IndexValue,
  ) {
    super();
  }

  static of(startDate: CalendarDate, value: IndexValue): ForecastStep {
    return new ForecastStep(startDate, value);
  }

  equals(other: ForecastStep): boolean {
    return (
      this.startDate.equals(other.startDate) && this.value.equals(other.value)
    );
  }
}
