import {
  CalendarDate,
  CalendarDateRange,
  ValueObject,
} from '@investflow/shared-domain';
import Decimal from 'decimal.js';
import type { IndexValue } from '../../../index-histories/index-value.vo';

export interface IndexationPeriodProps {
  // The business days that earn, in order.
  readonly accrualDays: readonly CalendarDate[];
  // The period of the index whose value they earn.
  readonly valuePeriod: CalendarDateRange;
  // How much of that value each day earns, compounded: 1/252 of an annual rate.
  readonly dailyShare: Decimal;
}

// Business days of a title that earn the same value of its index.
export class IndexationPeriod extends ValueObject<IndexationPeriod> {
  private constructor(private readonly props: IndexationPeriodProps) {
    super();
  }

  static of(props: IndexationPeriodProps): IndexationPeriod {
    return new IndexationPeriod({ ...props });
  }

  get accrualDays(): readonly CalendarDate[] {
    return this.props.accrualDays;
  }

  get valuePeriod(): CalendarDateRange {
    return this.props.valuePeriod;
  }

  get dailyShare(): Decimal {
    return this.props.dailyShare;
  }

  // Without the days before the date; each one left earns the same share.
  startingOn(date: CalendarDate): IndexationPeriod {
    return new IndexationPeriod({
      ...this.props,
      accrualDays: this.accrualDays.filter((day) => day.isOnOrAfter(date)),
    });
  }

  dailyGrowthAt({ value }: IndexValue): Decimal {
    return value.plus(1).pow(this.dailyShare);
  }

  equals(other: IndexationPeriod): boolean {
    return (
      this.valuePeriod.equals(other.valuePeriod) &&
      this.dailyShare.equals(other.dailyShare) &&
      this.accrualDays.length === other.accrualDays.length &&
      this.accrualDays.every((day, i) => day.equals(other.accrualDays[i]))
    );
  }
}
