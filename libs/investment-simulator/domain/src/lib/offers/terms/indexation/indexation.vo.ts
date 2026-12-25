import {
  BusinessDayCalendar,
  CalendarDate,
  CalendarDateRange,
  CalendarMonth,
  DomainError,
  EAppErrorCode,
  ValueObject,
} from '@investflow/shared-domain';
import Decimal from 'decimal.js';
import { EEconomicIndex } from '../../../curves/economic-index.enum';
import { INDEX_VALUE_CONVENTIONS } from '../../../curves/index-value-convention.domain-service';
import { IndexationPeriod } from './indexation-period.vo';

// How a title follows its index until maturity: which values of the index it
// earns, on which days, and how much of each.
export abstract class Indexation extends ValueObject<Indexation> {
  protected constructor(
    readonly index: EEconomicIndex,
    readonly maturityDate: CalendarDate,
  ) {
    super();
  }

  // The contract B3 registers when the issuer sets no other (Caderno de
  // Fórmulas, CDB, 2.6).
  static underB3Default(
    index: EEconomicIndex,
    maturityDate: CalendarDate,
  ): Indexation {
    return B3_DEFAULT_INDEXATIONS[index](index, maturityDate);
  }

  periodsFrom(investmentDate: CalendarDate): readonly IndexationPeriod[] {
    const periods: IndexationPeriod[] = [];
    for (const whole of this.periodsBackFromMaturity()) {
      const period = whole.startingOn(investmentDate);
      if (period.accrualDays.length === 0) break;
      periods.push(period);
    }
    return periods.reverse();
  }

  // The latest period of the index the title reads.
  get lastValuePeriod(): CalendarDateRange {
    const [last] = this.periodsBackFromMaturity();
    return last.valuePeriod;
  }

  // The earliest one, for a title bought on this date.
  abstract firstValuePeriodFrom(
    investmentDate: CalendarDate,
  ): CalendarDateRange;

  // Whole periods from the last one back, without end, since a title may be
  // bought at any time.
  protected abstract periodsBackFromMaturity(): Iterable<IndexationPeriod>;

  abstract override equals(other: Indexation): boolean;
}

// Each business day earns the annual rate in force on it, so the index must be
// quoted as one.
export class DailyIndexation extends Indexation {
  private static readonly DAILY_SHARE = new Decimal(1).div(
    BusinessDayCalendar.DAYS_PER_YEAR,
  );

  static of(
    index: EEconomicIndex,
    maturityDate: CalendarDate,
  ): DailyIndexation {
    if (!INDEX_VALUE_CONVENTIONS[index].isAnnualRate) {
      throw unsuitableIndex(index);
    }
    return new DailyIndexation(index, maturityDate);
  }

  firstValuePeriodFrom(investmentDate: CalendarDate): CalendarDateRange {
    const day = BusinessDayCalendar.businessDayOnOrAfter(investmentDate);
    return CalendarDateRange.of(day, day);
  }

  protected *periodsBackFromMaturity(): Iterable<IndexationPeriod> {
    for (let day = this.maturityDate.addDays(-1); ; day = day.addDays(-1)) {
      if (!BusinessDayCalendar.isBusinessDay(day)) continue;
      yield IndexationPeriod.of({
        accrualDays: [day],
        valuePeriod: CalendarDateRange.of(day, day),
        dailyShare: DailyIndexation.DAILY_SHARE,
      });
    }
  }

  equals(other: Indexation): boolean {
    return (
      other instanceof DailyIndexation &&
      this.index === other.index &&
      this.maturityDate.equals(other.maturityDate)
    );
  }
}

// The title is corrected every month, on an anniversary, by the variation of the
// index over one month, so the index must not be quoted as an annual rate.
// Maturity is the last anniversary.
export class MonthlyIndexation extends Indexation {
  private constructor(
    index: EEconomicIndex,
    maturityDate: CalendarDate,
    // From the month whose variation applies to the anniversary's.
    readonly lagMonths: number,
  ) {
    super(index, maturityDate);
  }

  static of(
    index: EEconomicIndex,
    maturityDate: CalendarDate,
    lagMonths: number,
  ): MonthlyIndexation {
    if (INDEX_VALUE_CONVENTIONS[index].isAnnualRate) {
      throw unsuitableIndex(index);
    }
    return new MonthlyIndexation(index, maturityDate, lagMonths);
  }

  // Or the last day of a shorter month.
  get anniversaryDay(): number {
    return this.maturityDate.day;
  }

  firstValuePeriodFrom(investmentDate: CalendarDate): CalendarDateRange {
    const day = BusinessDayCalendar.businessDayOnOrAfter(investmentDate);
    let monthsBefore = 0;
    while (this.anniversary(monthsBefore + 1).isAfter(day)) monthsBefore++;
    return this.monthAppliedOn(this.anniversary(monthsBefore)).days;
  }

  // Spreads each month's variation evenly over all the business days between
  // two anniversaries, so a title bought between them earns only part of it.
  protected *periodsBackFromMaturity(): Iterable<IndexationPeriod> {
    for (let monthsBefore = 0; ; monthsBefore++) {
      const anniversary = this.anniversary(monthsBefore);
      const accrualDays = BusinessDayCalendar.businessDaysIn(
        CalendarDateRange.of(
          this.anniversary(monthsBefore + 1),
          anniversary.addDays(-1),
        ),
      );
      yield IndexationPeriod.of({
        accrualDays,
        valuePeriod: this.monthAppliedOn(anniversary).days,
        dailyShare: new Decimal(1).div(accrualDays.length),
      });
    }
  }

  // Always counted from maturity: counted from the next anniversary, a 31st
  // would become a 28th for good after a February.
  private anniversary(monthsBeforeMaturity: number): CalendarDate {
    return this.maturityDate.addMonths(-monthsBeforeMaturity);
  }

  private monthAppliedOn(anniversary: CalendarDate): CalendarMonth {
    const { start } = CalendarMonth.containing(anniversary).days;
    return CalendarMonth.containing(start.addMonths(-this.lagMonths));
  }

  equals(other: Indexation): boolean {
    return (
      other instanceof MonthlyIndexation &&
      this.index === other.index &&
      this.maturityDate.equals(other.maturityDate) &&
      this.lagMonths === other.lagMonths
    );
  }
}

function unsuitableIndex(index: EEconomicIndex): DomainError {
  return new DomainError('O índice não permite esta correção.', {
    code: EAppErrorCode.OFFER_REMUNERATION_INVARIANT,
    kind: 'unexpected',
    metadata: { index },
  });
}

// The IPCA of a month is out by the 15th of the next one, so an earlier
// anniversary has to use the month before that.
const IPCA_PUBLISHED_BY_DAY = 15;

const B3_DEFAULT_INDEXATIONS: Readonly<
  Record<
    EEconomicIndex,
    (index: EEconomicIndex, maturityDate: CalendarDate) => Indexation
  >
> = {
  [EEconomicIndex.CDI]: DailyIndexation.of,
  [EEconomicIndex.SELIC]: DailyIndexation.of,
  [EEconomicIndex.IPCA]: (index, maturityDate) =>
    MonthlyIndexation.of(
      index,
      maturityDate,
      maturityDate.day < IPCA_PUBLISHED_BY_DAY ? 2 : 1,
    ),
};
