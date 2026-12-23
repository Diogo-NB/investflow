import {
  CalendarDate,
  CalendarDateRange,
  CalendarMonth,
  ValueObject,
} from '@investflow/shared-domain';
import Decimal from 'decimal.js';

// The median of what respondents expect for a whole month or a whole year.
export class ForecastMedian extends ValueObject<ForecastMedian> {
  private constructor(
    readonly period: CalendarDateRange,
    // In the index's own unit over the period: a fraction for the IPCA.
    readonly value: Decimal,
  ) {
    super();
  }

  static ofMonth(month: CalendarMonth, value: Decimal): ForecastMedian {
    return new ForecastMedian(month.days, value);
  }

  static ofYear(year: number, value: Decimal): ForecastMedian {
    return new ForecastMedian(
      CalendarDateRange.of(
        CalendarDate.of(`${year}-01-01`),
        CalendarDate.of(`${year}-12-31`),
      ),
      value,
    );
  }

  // For periods already stored.
  static restore(period: CalendarDateRange, value: Decimal): ForecastMedian {
    return new ForecastMedian(period, value);
  }

  equals(other: ForecastMedian): boolean {
    return this.period.equals(other.period) && this.value.equals(other.value);
  }
}
