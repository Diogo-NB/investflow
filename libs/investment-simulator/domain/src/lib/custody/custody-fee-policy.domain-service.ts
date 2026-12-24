import { BusinessDayCalendar, Money, Rate } from '@investflow/shared-domain';
import type { DailyGrossBalance } from '../calculations/balance-evolution.vo';

export interface CustodyFeePolicyProps {
  readonly annualRate: Rate;
  // The part of the balance that pays nothing.
  readonly exemptBalance: Money;
}

// What the exchange charges for keeping a title: a share of each day's
// balance, all paid at maturity. It is not a tax and does not reduce one.
export class CustodyFeePolicy {
  constructor(private readonly props: CustodyFeePolicyProps) {}

  get annualRate(): Rate {
    return this.props.annualRate;
  }

  get exemptBalance(): Money {
    return this.props.exemptBalance;
  }

  // One balance per business day after the investment date.
  feeOn(dailyBalances: readonly DailyGrossBalance[]): Money {
    const { annualRate, exemptBalance } = this.props;
    const chargedBalance = dailyBalances.reduce(
      (total, { grossBalance }) =>
        grossBalance.greaterThan(exemptBalance)
          ? total.add(grossBalance.subtract(exemptBalance))
          : total,
      Money.zero(exemptBalance.currency),
    );
    return chargedBalance.times(
      annualRate.value.div(BusinessDayCalendar.DAYS_PER_YEAR),
    );
  }
}
