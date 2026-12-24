import { Result, ValueObject } from '@investflow/shared-domain';
import { InvalidCopomMeetingError } from './copom-meeting.error';

const MEETINGS_PER_YEAR = 8;

// One of the 8 meetings a year in which Copom decides the target SELIC.
export class CopomMeeting extends ValueObject<CopomMeeting> {
  private constructor(
    readonly number: number,
    readonly year: number,
  ) {
    super();
  }

  static create(
    number: number,
    year: number,
  ): Result<CopomMeeting, InvalidCopomMeetingError> {
    if (!Number.isInteger(number) || number < 1 || number > MEETINGS_PER_YEAR) {
      return Result.err(
        new InvalidCopomMeetingError(number, year, MEETINGS_PER_YEAR),
      );
    }
    return Result.ok(new CopomMeeting(number, year));
  }

  static of(number: number, year: number): CopomMeeting {
    const result = CopomMeeting.create(number, year);
    if (result.isErr()) throw result.error;
    return result.value;
  }

  static lastOf(year: number): CopomMeeting {
    return new CopomMeeting(MEETINGS_PER_YEAR, year);
  }

  // Null after the last meeting of the year.
  get nextInYear(): CopomMeeting | null {
    return this.number < MEETINGS_PER_YEAR
      ? new CopomMeeting(this.number + 1, this.year)
      : null;
  }

  equals(other: CopomMeeting): boolean {
    return this.number === other.number && this.year === other.year;
  }
}
