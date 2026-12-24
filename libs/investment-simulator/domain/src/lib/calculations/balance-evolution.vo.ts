import {
  CalendarDate,
  CalendarMonth,
  Money,
  ValueObject,
} from '@investflow/shared-domain';
import { InvestmentTerm } from './investment-term.vo';

export interface DailyGrossBalance {
  readonly date: CalendarDate;
  readonly grossBalance: Money;
}

export interface MonthClosing {
  readonly month: CalendarMonth;
  // Those of the term in this month, fewer in its first and last.
  readonly businessDays: number;
  // Of its last business day in the term.
  readonly closingGrossBalance: Money;
}

export interface MonthlyBalance extends MonthClosing {
  readonly monthGrossEarnings: Money;
  // Since the investment date.
  readonly accumulatedGrossEarnings: Money;
}

// How the balance of an investment grows month by month ("evolução do saldo").
// All gross, since taxes are due only at maturity. Earnings are differences
// between balances, so they cannot disagree with them.
export class BalanceEvolution extends ValueObject<BalanceEvolution> {
  readonly months: readonly MonthlyBalance[];

  private constructor(
    readonly principal: Money,
    closings: readonly MonthClosing[],
  ) {
    super();
    let previousBalance = principal;
    this.months = closings.map(
      ({ month, businessDays, closingGrossBalance }) => {
        const monthGrossEarnings =
          closingGrossBalance.subtract(previousBalance);
        previousBalance = closingGrossBalance;
        return {
          month,
          businessDays,
          closingGrossBalance,
          monthGrossEarnings,
          accumulatedGrossEarnings: closingGrossBalance.subtract(principal),
        };
      },
    );
  }

  // The closings must be sorted by month.
  static fromMonths(
    principal: Money,
    closings: readonly MonthClosing[],
  ): BalanceEvolution {
    return new BalanceEvolution(principal, closings);
  }

  // The balances must be sorted by date, one per business day.
  static fromDays(
    principal: Money,
    dailyBalances: readonly DailyGrossBalance[],
  ): BalanceEvolution {
    const closings: MonthClosing[] = [];
    for (const { date, grossBalance } of dailyBalances) {
      const current = closings.at(-1);
      if (current && !date.isAfter(current.month.days.end)) {
        closings[closings.length - 1] = {
          month: current.month,
          businessDays: current.businessDays + 1,
          closingGrossBalance: grossBalance,
        };
      } else {
        closings.push({
          month: CalendarMonth.containing(date),
          businessDays: 1,
          closingGrossBalance: grossBalance,
        });
      }
    }
    return new BalanceEvolution(principal, closings);
  }

  get finalGrossBalance(): Money {
    return this.months.at(-1)?.closingGrossBalance ?? this.principal;
  }

  get businessDays(): number {
    return this.months.reduce((total, month) => total + month.businessDays, 0);
  }

  // Whether it has every business day of the term and ends in its last month.
  covers(term: InvestmentTerm): boolean {
    const lastMonth = this.months.at(-1)?.month;
    return (
      this.businessDays === term.businessDays &&
      lastMonth !== undefined &&
      lastMonth.equals(CalendarMonth.containing(term.maturityDate))
    );
  }

  equals(other: BalanceEvolution): boolean {
    return (
      this.principal.equals(other.principal) &&
      this.months.length === other.months.length &&
      this.months.every((month, index) => {
        const otherMonth = other.months[index];
        return (
          month.month.equals(otherMonth.month) &&
          month.businessDays === otherMonth.businessDays &&
          month.closingGrossBalance.equals(otherMonth.closingGrossBalance)
        );
      })
    );
  }
}
