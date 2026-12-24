import {
  CalendarDate,
  EAppErrorCode,
  Money,
  Rate,
} from '@investflow/shared-domain';
import type { TaxAssessment } from '../../taxes/tax-assessment.type';
import { BalanceEvolution } from '../balance-evolution.vo';
import { InvestmentProjection } from '../investment-projection.vo';
import { InvestmentTerm } from '../investment-term.vo';

const term = InvestmentTerm.of({
  investmentDate: CalendarDate.of('2026-01-02'),
  maturityDate: CalendarDate.of('2026-01-06'),
  businessDays: 2,
});

const day = (date: string, gross: string) => ({
  date: CalendarDate.of(date),
  grossBalance: Money.of(gross),
});

const taxes = (total: string): TaxAssessment => ({
  iof: { base: Money.of('100'), rate: Rate.of('0.86'), amount: Money.of('86') },
  incomeTax: {
    base: Money.of('14'),
    rate: Rate.of('0.225'),
    amount: Money.of('3.15'),
  },
  total: Money.of(total),
});

const PRINCIPAL = Money.of('1000');

function projection(
  days = [day('2026-01-05', '1050'), day('2026-01-06', '1100')],
  custodyFee = '0',
  totalTaxes = '89.15',
) {
  return InvestmentProjection.create({
    term,
    balanceEvolution: BalanceEvolution.fromDays(PRINCIPAL, days),
    taxes: taxes(totalTaxes),
    custodyFee: Money.of(custodyFee),
  });
}

describe('InvestmentProjection value object', () => {
  it('derives the gross outcome from the last balance', () => {
    const { gross } = projection();
    expect(gross.finalBalance.amount.toFixed()).toBe('1100');
    expect(gross.earnings.amount.toFixed()).toBe('100');
    expect(gross.rateOfReturn.forPeriod.toFixed()).toBe('0.1');
  });

  it('derives the net outcome by deducting every tax from the gross one', () => {
    const { net } = projection();
    expect(net.principal.amount.toFixed()).toBe('1000');
    expect(net.finalBalance.amount.toFixed()).toBe('1010.85');
    expect(net.earnings.amount.toFixed()).toBe('10.85');
    expect(net.rateOfReturn.forPeriod.toFixed()).toBe('0.01085');
  });

  it('deducts the custody fee from the net outcome only', () => {
    const { gross, net } = projection(undefined, '0.85');
    expect(gross.finalBalance.amount.toFixed()).toBe('1100');
    expect(net.finalBalance.amount.toFixed()).toBe('1010');
  });

  it('rejects balances that do not cover the term', () => {
    expect(() => projection([day('2026-01-06', '1100')])).toThrow(
      expect.objectContaining({
        code: EAppErrorCode.INVESTMENT_SCENARIO_INVARIANT,
      }),
    );
  });

  it('differs from one that splits the same deductions otherwise', () => {
    const withFee = projection(undefined, '1', '88.15');
    const withoutFee = projection(undefined, '0', '89.15');

    expect(withFee.net.equals(withoutFee.net)).toBe(true);
    expect(withFee.equals(withoutFee)).toBe(false);
    expect(withFee.equals(projection(undefined, '1', '88.15'))).toBe(true);
  });

  it('differs from one with the same outcomes and other months', () => {
    const longer = InvestmentTerm.of({
      investmentDate: CalendarDate.of('2026-01-29'),
      maturityDate: CalendarDate.of('2026-02-02'),
      businessDays: 2,
    });
    const withJanuaryAt = (gross: string) =>
      InvestmentProjection.create({
        term: longer,
        balanceEvolution: BalanceEvolution.fromDays(PRINCIPAL, [
          day('2026-01-30', gross),
          day('2026-02-02', '1100'),
        ]),
        taxes: taxes('89.15'),
        custodyFee: Money.zero(),
      });

    expect(withJanuaryAt('1050').equals(withJanuaryAt('1050'))).toBe(true);
    expect(withJanuaryAt('1050').equals(withJanuaryAt('1060'))).toBe(false);
  });
});
