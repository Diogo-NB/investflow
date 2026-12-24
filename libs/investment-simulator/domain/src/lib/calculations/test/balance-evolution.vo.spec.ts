import { CalendarDate, CalendarMonth, Money } from '@investflow/shared-domain';
import { BalanceEvolution } from '../balance-evolution.vo';
import { InvestmentTerm } from '../investment-term.vo';

const PRINCIPAL = Money.of('1000');

const day = (date: string, gross: string) => ({
  date: CalendarDate.of(date),
  grossBalance: Money.of(gross),
});

const closing = (month: string, businessDays: number, gross: string) => ({
  month: CalendarMonth.containing(CalendarDate.of(`${month}-01`)),
  businessDays,
  closingGrossBalance: Money.of(gross),
});

const term = (start: string, end: string, businessDays: number) =>
  InvestmentTerm.of({
    investmentDate: CalendarDate.of(start),
    maturityDate: CalendarDate.of(end),
    businessDays,
  });

describe('BalanceEvolution value object', () => {
  it("counts each month's days and closes it with the balance of the last", () => {
    const { months } = BalanceEvolution.fromDays(PRINCIPAL, [
      day('2026-01-30', '1000.1'),
      day('2026-02-02', '1000.3'),
      day('2026-02-27', '1000.2'),
      // The same month of another year, after a gap.
      day('2027-02-01', '1000.300000000000001'),
    ]);

    expect(
      months.map(({ month, businessDays, closingGrossBalance }) => [
        month.toIsoString(),
        businessDays,
        closingGrossBalance.amount.toFixed(),
      ]),
    ).toEqual([
      ['2026-01', 1, '1000.1'],
      ['2026-02', 2, '1000.2'],
      ['2027-02', 1, '1000.300000000000001'],
    ]);
  });

  it('derives what each month earned, alone and since the investment', () => {
    const { months } = BalanceEvolution.fromMonths(PRINCIPAL, [
      closing('2026-01', 20, '1000.1'),
      closing('2026-02', 18, '1000.600000000000001'),
      closing('2026-03', 22, '1000.2'),
    ]);

    expect(
      months.map(({ monthGrossEarnings, accumulatedGrossEarnings }) => [
        monthGrossEarnings.amount.toFixed(),
        accumulatedGrossEarnings.amount.toFixed(),
      ]),
    ).toEqual([
      ['0.1', '0.1'],
      ['0.500000000000001', '0.600000000000001'],
      ['-0.400000000000001', '0.2'],
    ]);
  });

  it('ends with the last closing balance, or the principal before any month', () => {
    const evolution = BalanceEvolution.fromMonths(PRINCIPAL, [
      closing('2026-01', 20, '1010'),
      closing('2026-02', 18, '1020'),
    ]);

    expect(evolution.finalGrossBalance.amount.toFixed()).toBe('1020');
    expect(evolution.businessDays).toBe(38);
    expect(
      BalanceEvolution.fromMonths(PRINCIPAL, []).finalGrossBalance.equals(
        PRINCIPAL,
      ),
    ).toBe(true);
  });

  it.each([
    [
      'all its days',
      [closing('2026-01', 1, '1'), closing('2026-02', 1, '2')],
      true,
    ],
    ['a day missing', [closing('2026-02', 1, '2')], false],
    ['an earlier last month', [closing('2026-01', 2, '2')], false],
    ['no month', [], false],
  ])(
    'tells whether it covers a term when it has %s',
    (_, closings, isCovered) => {
      expect(
        BalanceEvolution.fromMonths(PRINCIPAL, closings).covers(
          term('2026-01-29', '2026-02-02', 2),
        ),
      ).toBe(isCovered);
    },
  );

  it('equals only an evolution with the same principal and months', () => {
    const evolution = BalanceEvolution.fromDays(PRINCIPAL, [
      day('2026-01-30', '1010'),
      day('2026-02-02', '1030'),
    ]);
    const months = (january: string, days = 1) => [
      closing('2026-01', days, january),
      closing('2026-02', 1, '1030'),
    ];

    expect(
      evolution.equals(BalanceEvolution.fromMonths(PRINCIPAL, months('1010'))),
    ).toBe(true);
    for (const other of [
      // Other months between the same principal and final balance.
      BalanceEvolution.fromMonths(PRINCIPAL, months('1011')),
      BalanceEvolution.fromMonths(PRINCIPAL, months('1010', 2)),
      BalanceEvolution.fromMonths(PRINCIPAL, months('1010').slice(1)),
      BalanceEvolution.fromMonths(Money.of('1001'), months('1010')),
    ]) {
      expect(evolution.equals(other)).toBe(false);
    }
  });
});
