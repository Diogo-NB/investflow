import {
  BusinessDayCalendar,
  CalendarDate,
  CalendarDateRange,
  ValueObject,
} from '@investflow/shared-domain';
import { CopomMeetingDateUnknownError } from './copom-meeting.error';
import { CopomMeeting } from './copom-meeting.vo';

const WEDNESDAY = 3;
const DAYS_PER_WEEK = 7;
const DAYS_IN_52_WEEKS = 364;

export interface CopomDecision {
  readonly meeting: CopomMeeting;
  readonly date: CalendarDate;
}

// When the target SELIC decided at each Copom meeting is in force. The dates of
// a year are announced around the middle of the year before; until then each
// meeting is assumed 52 weeks after the same one of the year before, which was
// exact, or one or two weeks off, for every meeting since 2020.
export class CopomCalendar extends ValueObject<CopomCalendar> {
  private constructor(private readonly decisions: readonly CopomDecision[]) {
    super();
  }

  static of(decisions: readonly CopomDecision[]): CopomCalendar {
    return new CopomCalendar([...decisions]);
  }

  // Copom announces its decision on a Wednesday: the first after the date.
  static decisionDateAfter(date: CalendarDate): CalendarDate {
    const daysUntilWednesday =
      (WEDNESDAY - date.dayOfWeek + DAYS_PER_WEEK) % DAYS_PER_WEEK;
    return date.addDays(daysUntilWednesday || DAYS_PER_WEEK);
  }

  // Whether a decision could be in force over exactly this period, whatever the
  // meeting: a year never starts or ends in the middle of one.
  static isPeriodInForce({ start, end }: CalendarDateRange): boolean {
    return (
      start.year === end.year &&
      CopomCalendar.canTakeEffectOn(start) &&
      (end.equals(lastDayOf(end.year)) ||
        CopomCalendar.canTakeEffectOn(end.addDays(1)))
    );
  }

  // From the first business day after the decision until the next one takes
  // effect, or the year ends.
  inForce(meeting: CopomMeeting): CalendarDateRange {
    const next = meeting.nextInYear;
    return CalendarDateRange.of(
      firstDayInForce(this.decisionDateOf(meeting)),
      next
        ? firstDayInForce(this.decisionDateOf(next)).addDays(-1)
        : lastDayOf(meeting.year),
    );
  }

  equals(other: CopomCalendar): boolean {
    return (
      this.decisions.length === other.decisions.length &&
      this.decisions.every(
        ({ meeting, date }, i) =>
          meeting.equals(other.decisions[i].meeting) &&
          date.equals(other.decisions[i].date),
      )
    );
  }

  private static canTakeEffectOn(date: CalendarDate): boolean {
    const lastDecision = CopomCalendar.decisionDateAfter(
      date.addDays(-DAYS_PER_WEEK - 1),
    );
    return firstDayInForce(lastDecision).equals(date);
  }

  private decisionDateOf(meeting: CopomMeeting): CalendarDate {
    const lastKnown = this.decisions
      .filter(
        (known) =>
          known.meeting.number === meeting.number &&
          known.meeting.year <= meeting.year,
      )
      .sort((a, b) => b.meeting.year - a.meeting.year)
      .at(0);
    if (!lastKnown) throw new CopomMeetingDateUnknownError(meeting);

    const yearsAfter = meeting.year - lastKnown.meeting.year;
    return lastKnown.date.addDays(yearsAfter * DAYS_IN_52_WEEKS);
  }
}

function firstDayInForce(decision: CalendarDate): CalendarDate {
  return BusinessDayCalendar.businessDayOnOrAfter(decision.addDays(1));
}

function lastDayOf(year: number): CalendarDate {
  return CalendarDate.of(`${year}-12-31`);
}
