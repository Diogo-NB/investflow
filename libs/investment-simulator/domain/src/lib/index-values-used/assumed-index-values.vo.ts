import { CalendarDate, ValueObject } from '@investflow/shared-domain';

export interface AssumedIndexValuesProps {
  // The last date whose value is read.
  readonly lastDateRead: CalendarDate;
  readonly lastPublishedDate: CalendarDate;
  readonly forecast: AssumedForecast;
}

export interface AssumedForecast {
  // Null for the market's.
  readonly ownerId: string | null;
  // The last date surveyed; null without a survey.
  readonly surveyEndDate: CalendarDate | null;
}

// Which of the values read for an index are not published, and so what a result
// rests on.
export class AssumedIndexValues extends ValueObject<AssumedIndexValues> {
  private constructor(
    // The first date read that follows the forecast, which repeats the last
    // published value until its next change. Null when none does.
    readonly usedFrom: CalendarDate | null,
    // The first date read that only holds the last value known. Null when none
    // does.
    readonly heldFrom: CalendarDate | null,
  ) {
    super();
  }

  static of({
    lastDateRead,
    lastPublishedDate,
    forecast,
  }: AssumedIndexValuesProps): AssumedIndexValues {
    if (!lastDateRead.isAfter(lastPublishedDate)) {
      return new AssumedIndexValues(null, null);
    }
    const firstAssumed = lastPublishedDate.addDays(1);
    const { ownerId, surveyEndDate } = forecast;
    // A user means the last value to go on.
    if (ownerId !== null) return new AssumedIndexValues(firstAssumed, null);
    if (!surveyEndDate) return new AssumedIndexValues(null, firstAssumed);
    // Past the last date surveyed, what is held is the survey's last value.
    const firstHeld = surveyEndDate.isAfter(lastPublishedDate)
      ? surveyEndDate.addDays(1)
      : firstAssumed;
    return new AssumedIndexValues(
      firstAssumed,
      lastDateRead.isBefore(firstHeld) ? null : firstHeld,
    );
  }

  equals(other: AssumedIndexValues): boolean {
    return (
      ValueObject.areEqual(this.usedFrom, other.usedFrom) &&
      ValueObject.areEqual(this.heldFrom, other.heldFrom)
    );
  }
}
