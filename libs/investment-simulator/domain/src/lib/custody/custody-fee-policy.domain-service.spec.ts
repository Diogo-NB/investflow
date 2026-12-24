import { CalendarDate, Money, Rate } from '@investflow/shared-domain';
import { CustodyFeePolicy } from './custody-fee-policy.domain-service';

// 0.0252 a year is 0.0001 of the balance a business day.
const policy = (exemptBalance: string) =>
  new CustodyFeePolicy({
    annualRate: Rate.of('0.0252'),
    exemptBalance: Money.of(exemptBalance),
  });

const balances = (...amounts: string[]) =>
  amounts.map((amount, index) => ({
    date: CalendarDate.of('2026-01-05').addDays(index),
    grossBalance: Money.of(amount),
  }));

describe('CustodyFeePolicy', () => {
  it('charges a share of each daily balance', () => {
    expect(policy('0').feeOn(balances('1000', '2000')).amount.toFixed()).toBe(
      '0.3',
    );
  });

  it('charges only the part of a balance above the exempt one', () => {
    expect(
      policy('10000')
        .feeOn(balances('9999', '10000', '10500', '12000'))
        .amount.toFixed(),
    ).toBe('0.25');
  });

  it('charges nothing while the balance is exempt', () => {
    expect(policy('10000').feeOn(balances('5000', '10000')).isZero).toBe(true);
  });
});
