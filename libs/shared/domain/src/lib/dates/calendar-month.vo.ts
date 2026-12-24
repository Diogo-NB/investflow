import { ValueObject } from '../foundations/value-object.base';
import { CalendarDateRange } from './calendar-date-range.vo';
import { CalendarDate } from './calendar-date.vo';

export class CalendarMonth extends ValueObject<CalendarMonth> {
  private constructor(
    // From the first day to the last, both included.
    readonly days: CalendarDateRange,
  ) {
    super();
  }

  static containing(date: CalendarDate): CalendarMonth {
    const firstDay = date.addDays(1 - date.day);
    return new CalendarMonth(
      CalendarDateRange.of(firstDay, firstDay.addDays(date.daysInMonth - 1)),
    );
  }

  // YYYY-MM, which sorts by time.
  toIsoString(): string {
    return this.days.start.toIsoString().slice(0, 7);
  }

  equals(other: CalendarMonth): boolean {
    return this.days.equals(other.days);
  }
}
