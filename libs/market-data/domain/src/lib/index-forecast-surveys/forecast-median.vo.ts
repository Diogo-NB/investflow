import {
  CalendarDate,
  CalendarDateRange,
  CalendarMonth,
  ValueObject,
} from '@investflow/shared-domain';
import Decimal from 'decimal.js';
import { CopomCalendar } from '../copom-meetings/copom-calendar.vo';
import { CopomMeeting } from '../copom-meetings/copom-meeting.vo';

// The median of what respondents expect for a period. What it says of the period
// depends on the index (FORECAST_MEDIAN_CONVENTIONS).
export class ForecastMedian extends ValueObject<ForecastMedian> {
  private constructor(
    readonly period: CalendarDateRange,
    // A fraction: 0.41% is 0.0041.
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

  static ofMeeting(
    meeting: CopomMeeting,
    calendar: CopomCalendar,
    value: Decimal,
  ): ForecastMedian {
    return new ForecastMedian(calendar.inForce(meeting), value);
  }

  // For periods already stored.
  static restore(period: CalendarDateRange, value: Decimal): ForecastMedian {
    return new ForecastMedian(period, value);
  }

  equals(other: ForecastMedian): boolean {
    return this.period.equals(other.period) && this.value.equals(other.value);
  }
}
