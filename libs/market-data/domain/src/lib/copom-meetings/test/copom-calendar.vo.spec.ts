import { CalendarDate, EAppErrorCode } from '@investflow/shared-domain';
import { CopomCalendar } from '../copom-calendar.vo';
import { CopomMeeting } from '../copom-meeting.vo';

const calendarOf = (
  decisions: readonly (readonly [number, number, string])[],
) =>
  CopomCalendar.of(
    decisions.map(([number, year, date]) => ({
      meeting: CopomMeeting.of(number, year),
      date: CalendarDate.of(date),
    })),
  );

const CALENDAR = calendarOf([
  [4, 2025, '2025-06-18'],
  [5, 2025, '2025-07-30'],
  [1, 2027, '2027-01-27'],
  [2, 2027, '2027-03-17'],
  [7, 2027, '2027-10-27'],
  [8, 2027, '2027-12-08'],
]);

const inForce = (number: number, year: number, calendar = CALENDAR) => {
  const { start, end } = calendar.inForce(CopomMeeting.of(number, year));
  return [start.toIsoString(), end.toIsoString()];
};

describe('CopomCalendar', () => {
  it('puts a decision in force from the next business day until the next one is', () => {
    expect(inForce(1, 2027)).toEqual(['2027-01-28', '2027-03-17']);
    // 2025-06-19 was Corpus Christi.
    expect(inForce(4, 2025)).toEqual(['2025-06-20', '2025-07-30']);
  });

  it('ends the last meeting of a year with the year', () => {
    expect(inForce(8, 2027)).toEqual(['2027-12-09', '2027-12-31']);
  });

  it('assumes an unknown date 52 weeks after each year before it', () => {
    expect(inForce(1, 2028)).toEqual(['2028-01-27', '2028-03-15']);
    expect(inForce(8, 2031)).toEqual(['2031-12-04', '2031-12-31']);
  });

  it('counts from the newest year known, in any order', () => {
    const calendar = calendarOf([
      [8, 2026, '2026-12-09'],
      [8, 2025, '2025-12-10'],
      [8, 2024, '2024-12-11'],
    ]);

    expect(inForce(8, 2025, calendar)).toEqual(['2025-12-11', '2025-12-31']);
    expect(inForce(8, 2027, calendar)).toEqual(['2027-12-09', '2027-12-31']);
  });

  it('fails for a meeting no year before has', () => {
    expect(() => inForce(3, 2027)).toThrow(
      expect.objectContaining({
        code: EAppErrorCode.COPOM_MEETING_DATE_UNKNOWN,
      }),
    );
  });

  it.each([
    ['2027-01-22', '2027-01-27'],
    ['2027-01-26', '2027-01-27'],
    ['2027-01-27', '2027-02-03'],
  ])('decides after %s on the Wednesday %s', (date, expected) => {
    expect(
      CopomCalendar.decisionDateAfter(CalendarDate.of(date)).toIsoString(),
    ).toBe(expected);
  });
});
