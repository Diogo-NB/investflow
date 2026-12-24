import {
  CalendarDate,
  CalendarDateRange,
  ValueObject,
} from '@investflow/shared-domain';

export interface AssumedCurveValuesProps {
  // The last date whose value is read from the curve.
  readonly lastDateRead: CalendarDate;
  readonly lastDeclaredDate: CalendarDate;
  readonly forecast: SurveyedForecast | null;
}

// A forecast in the curve, which starts after the last declared date.
export interface SurveyedForecast {
  readonly surveyDate: CalendarDate;
  readonly end: CalendarDate;
}

export interface AssumedForecast {
  readonly surveyDate: CalendarDate;
  // The dates read that follow it.
  readonly range: CalendarDateRange;
}

// Which of the values read from a curve are not declared in it, and so what a
// result rests on.
export class AssumedCurveValues extends ValueObject<AssumedCurveValues> {
  private constructor(
    readonly forecast: AssumedForecast | null,
    // The first date read for which the last known value is held.
    readonly heldFrom: CalendarDate | null,
  ) {
    super();
  }

  static of({
    lastDateRead,
    lastDeclaredDate,
    forecast,
  }: AssumedCurveValuesProps): AssumedCurveValues {
    if (!lastDateRead.isAfter(lastDeclaredDate)) {
      return new AssumedCurveValues(null, null);
    }
    const firstAssumed = lastDeclaredDate.addDays(1);
    if (!forecast) return new AssumedCurveValues(null, firstAssumed);

    const { surveyDate, end } = forecast;
    const isHeldAfterForecast = lastDateRead.isAfter(end);
    return new AssumedCurveValues(
      {
        surveyDate,
        range: CalendarDateRange.of(
          firstAssumed,
          isHeldAfterForecast ? end : lastDateRead,
        ),
      },
      isHeldAfterForecast ? end.addDays(1) : null,
    );
  }

  equals(other: AssumedCurveValues): boolean {
    return (
      ValueObject.areEqual(
        this.forecast?.surveyDate,
        other.forecast?.surveyDate,
      ) &&
      ValueObject.areEqual(this.forecast?.range, other.forecast?.range) &&
      ValueObject.areEqual(this.heldFrom, other.heldFrom)
    );
  }
}
