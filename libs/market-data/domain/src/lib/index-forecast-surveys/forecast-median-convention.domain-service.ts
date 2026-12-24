import { CalendarDateRange, CalendarMonth } from '@investflow/shared-domain';
import { CopomCalendar } from '../copom-meetings/copom-calendar.vo';
import { EPublishedIndex } from '../published-index-series/published-index.enum';
import { ForecastIndex } from './forecast-index.type';

// What a median of an index says of its period, and so which periods it can
// have. Everything a survey does differently from one index to another is here.
export abstract class ForecastMedianConvention {
  abstract acceptsPeriod(period: CalendarDateRange): boolean;
}

// The index's change from the start to the end of a whole month or a whole
// year.
export class ChangeOverPeriodConvention extends ForecastMedianConvention {
  acceptsPeriod({ start, end }: CalendarDateRange): boolean {
    const isWholeMonth = CalendarMonth.containing(start).days.end.equals(end);
    const isWholeYear =
      start.month === 1 && end.month === 12 && start.year === end.year;
    return (
      start.isFirstDayOfMonth &&
      end.isLastDayOfMonth &&
      (isWholeMonth || isWholeYear)
    );
  }
}

// The annual rate in force on every day of the period, decided at one Copom
// meeting.
export class RateInForceConvention extends ForecastMedianConvention {
  acceptsPeriod(period: CalendarDateRange): boolean {
    return CopomCalendar.isPeriodInForce(period);
  }
}

export const FORECAST_MEDIAN_CONVENTIONS: Readonly<
  Record<ForecastIndex, ForecastMedianConvention>
> = {
  [EPublishedIndex.IPCA]: new ChangeOverPeriodConvention(),
  [EPublishedIndex.SELIC_TARGET]: new RateInForceConvention(),
};
