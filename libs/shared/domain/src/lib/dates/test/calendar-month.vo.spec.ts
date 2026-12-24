import { CalendarDate } from '../calendar-date.vo';
import { CalendarMonth } from '../calendar-month.vo';

const monthOf = (date: string) =>
  CalendarMonth.containing(CalendarDate.of(date));

describe('CalendarMonth', () => {
  it.each([
    ['2026-08-01', '2026-08-01', '2026-08-31'],
    ['2026-08-31', '2026-08-01', '2026-08-31'],
    ['2026-02-15', '2026-02-01', '2026-02-28'],
    ['2024-02-29', '2024-02-01', '2024-02-29'],
    ['2026-12-10', '2026-12-01', '2026-12-31'],
  ])('covers the whole month of %s', (date, first, last) => {
    const { start, end } = monthOf(date).days;

    expect(start.toIsoString()).toBe(first);
    expect(end.toIsoString()).toBe(last);
  });

  it('is the same month for any of its days, and only of its year', () => {
    expect(monthOf('2026-08-01').equals(monthOf('2026-08-31'))).toBe(true);
    expect(monthOf('2026-08-01').equals(monthOf('2025-08-01'))).toBe(false);
    expect(monthOf('2026-08-31').toIsoString()).toBe('2026-08');
  });
});
