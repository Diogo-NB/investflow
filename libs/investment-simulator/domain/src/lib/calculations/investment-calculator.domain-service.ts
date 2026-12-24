import {
  BusinessDayCalendar,
  CalendarDate,
  CalendarDateRange,
  Money,
  Result,
} from '@investflow/shared-domain';
import Decimal from 'decimal.js';
import { TITLE_TYPE_RULES } from '../offers/title-type-rules';
import { TaxCalculator } from '../taxes/tax-calculator.domain-service';
import { BalanceEvolution, DailyGrossBalance } from './balance-evolution.vo';
import { InvestmentCalculationError } from './investment-calculation.error';
import { InvestmentProjection } from './investment-projection.vo';
import { InvestmentScenario } from './investment-scenario.vo';
import { InvestmentTerm } from './investment-term.vo';

// Business days that grow the balance by the same factor.
interface GrowthPeriod {
  readonly accrualDays: readonly CalendarDate[];
  readonly dailyGrowth: Decimal;
}

export class InvestmentCalculator {
  private readonly taxes = new TaxCalculator();

  calculate(
    scenario: InvestmentScenario,
  ): Result<InvestmentProjection, InvestmentCalculationError> {
    const growthPeriods = this.growthPeriods(scenario);
    if (growthPeriods.isErr()) return growthPeriods;

    // Inputs are validated; only numeric overflow can fail from here on.
    return Result.fromThrowable(
      () => this.project(scenario, growthPeriods.value),
      InvestmentCalculationError.failed,
    );
  }

  private growthPeriods({
    accrual,
    investmentDate,
    maturityDate,
  }: InvestmentScenario): Result<
    readonly GrowthPeriod[],
    InvestmentCalculationError
  > {
    if (accrual.kind === 'FIXED_RATE') {
      return Result.ok([
        {
          accrualDays: BusinessDayCalendar.businessDaysIn(
            CalendarDateRange.of(investmentDate, maturityDate.addDays(-1)),
          ),
          dailyGrowth: accrual.remuneration.dailyGrowth,
        },
      ]);
    }
    const { remuneration, indexation, indexValues } = accrual;
    const periods = indexation.periodsFrom(investmentDate);
    const covered = indexValues.checkCoverage(
      periods.map(({ valuePeriod }) => valuePeriod),
    );
    if (covered.isErr()) {
      return Result.err(
        InvestmentCalculationError.curveCoverageMissing(covered.error),
      );
    }

    // Fractional powers are costly, and an index keeps its value over many
    // periods: 25 years of CDI have thousands of periods and few values.
    const growths = new Map<string, Decimal>();
    return Result.ok(
      periods.map((period) => {
        const value = indexValues.valueOver(period.valuePeriod).value;
        const key = `${value.value}|${period.dailyShare}`;
        const dailyGrowth =
          growths.get(key) ??
          remuneration.dailyGrowth(period.dailyGrowthAt(value));
        growths.set(key, dailyGrowth);
        return { accrualDays: period.accrualDays, dailyGrowth };
      }),
    );
  }

  private project(
    scenario: InvestmentScenario,
    growthPeriods: readonly GrowthPeriod[],
  ): InvestmentProjection {
    const { principal, titleType, investmentDate, maturityDate } = scenario;
    const businessDays = growthPeriods.reduce(
      (total, { accrualDays }) => total + accrualDays.length,
      0,
    );
    const term = InvestmentTerm.of({
      investmentDate,
      maturityDate,
      businessDays,
    });
    const dailyBalances = this.accrue(principal, term, growthPeriods);
    const balanceEvolution = BalanceEvolution.fromDays(
      principal,
      dailyBalances,
    );
    const grossEarnings =
      balanceEvolution.finalGrossBalance.subtract(principal);
    const custodyFee = TITLE_TYPE_RULES[titleType].remunerations.ruleFor(
      scenario.accrual.remuneration,
    )?.custodyFee;
    return InvestmentProjection.create({
      term,
      balanceEvolution,
      taxes: this.taxes.assess(titleType, grossEarnings, term),
      custodyFee:
        custodyFee?.feeOn(dailyBalances) ?? Money.zero(principal.currency),
    });
  }

  // A day's balance is what the days before it earned. The investment date has
  // none before it, and the payment date, which gets the last one, earns
  // nothing.
  private accrue(
    principal: Money,
    { investmentDate, paymentDate }: InvestmentTerm,
    growthPeriods: readonly GrowthPeriod[],
  ): readonly DailyGrossBalance[] {
    const balances: DailyGrossBalance[] = [];
    let grossBalance = principal;
    for (const { accrualDays, dailyGrowth } of growthPeriods) {
      for (const day of accrualDays) {
        if (day.isAfter(investmentDate)) {
          balances.push({ date: day, grossBalance });
        }
        grossBalance = grossBalance.times(dailyGrowth);
      }
    }
    balances.push({ date: paymentDate, grossBalance });
    return balances;
  }
}
