import { ValueObject } from '@investflow/shared-domain';

const MEETINGS_PER_YEAR = 8;

// One of the 8 meetings a year in which Copom decides the target SELIC.
export class CopomMeeting extends ValueObject<CopomMeeting> {
  private constructor(
    readonly number: number,
    readonly year: number,
  ) {
    super();
  }

  static of(number: number, year: number): CopomMeeting {
    return new CopomMeeting(number, year);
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
