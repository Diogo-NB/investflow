import { CalendarDate, EAppErrorCode } from '@investflow/shared-domain';
import { EEconomicIndex } from '../../../../curves/economic-index.enum';
import { IndexValue } from '../../../../curves/index-value.vo';
import {
  DailyIndexation,
  Indexation,
  MonthlyIndexation,
} from '../indexation.vo';

const under = (index: EEconomicIndex, maturityDate: string) =>
  Indexation.underB3Default(index, CalendarDate.of(maturityDate));

// First and last day that earn, the month applied, and the days it is spread over.
function periodsOf(investmentDate: string, maturityDate: string) {
  return under(EEconomicIndex.IPCA, maturityDate)
    .periodsFrom(CalendarDate.of(investmentDate))
    .map(({ accrualDays, valuePeriod, dailyShare }) => [
      accrualDays[0].toIsoString(),
      accrualDays[accrualDays.length - 1].toIsoString(),
      valuePeriod.start.toIsoString().slice(0, 7),
      dailyShare.pow(-1).toNumber(),
    ]);
}

describe('Indexation under the B3 default contract', () => {
  it.each([EEconomicIndex.CDI, EEconomicIndex.SELIC])(
    'earns the %s rate of each business day before maturity',
    (index) => {
      const indexation = under(index, '2026-10-13');

      expect(indexation).toBeInstanceOf(DailyIndexation);
      // Monday the 12th is a holiday.
      const periods = indexation.periodsFrom(CalendarDate.of('2026-10-08'));
      expect(
        periods.map(({ accrualDays, valuePeriod }) => [
          accrualDays.map((day) => day.toIsoString()),
          valuePeriod.start.toIsoString(),
          valuePeriod.end.toIsoString(),
        ]),
      ).toEqual([
        [['2026-10-08'], '2026-10-08', '2026-10-08'],
        [['2026-10-09'], '2026-10-09', '2026-10-09'],
      ]);
      expect(
        periods[0]
          .dailyGrowthAt(IndexValue.of('0.1'))
          .pow(252)
          .toDecimalPlaces(10)
          .toFixed(),
      ).toBe('1.1');
    },
  );

  it('corrects by the IPCA every month, on the day of the maturity date', () => {
    expect(periodsOf('2026-04-17', '2026-06-17')).toEqual([
      ['2026-04-17', '2026-05-15', '2026-04', 19],
      ['2026-05-18', '2026-06-16', '2026-05', 21],
    ]);
  });

  it('counts only the days left of a period begun before the investment', () => {
    // From 2026-03-17, a period of 22 business days.
    expect(periodsOf('2026-04-10', '2026-04-17')).toEqual([
      ['2026-04-10', '2026-04-16', '2026-03', 22],
    ]);
  });

  it.each([
    ['2026-02-13', 2],
    ['2026-02-14', 2],
    ['2026-02-15', 1],
  ])('for a maturity on %s, applies the month %i before', (maturity, lag) => {
    const indexation = under(EEconomicIndex.IPCA, maturity);
    expect(indexation).toBeInstanceOf(MonthlyIndexation);
    expect((indexation as MonthlyIndexation).lagMonths).toBe(lag);
  });

  it('keeps a 31st on the last day of shorter months, without drifting', () => {
    const starts = periodsOf('2026-02-02', '2026-08-31').map(
      ([start]) => start,
    );
    // Saturday the 28th, then a 31st, a 30th, and Sunday the 31st.
    expect(starts).toEqual([
      '2026-02-02',
      '2026-03-02',
      '2026-03-31',
      '2026-04-30',
      '2026-06-01',
      '2026-06-30',
      '2026-07-31',
    ]);
  });

  it.each([
    [EEconomicIndex.CDI, '2026-10-19', '2026-10-16'],
    [EEconomicIndex.IPCA, '2027-01-10', '2026-11-30'],
    [EEconomicIndex.IPCA, '2027-01-15', '2026-12-31'],
  ])('reads the %s of a maturity on %s up to %s', (index, maturity, last) => {
    const indexation = under(index, maturity);
    const [period] = indexation
      .periodsFrom(CalendarDate.of('2026-10-02'))
      .slice(-1);

    expect(indexation.lastValuePeriod.end.toIsoString()).toBe(last);
    expect(period.valuePeriod.equals(indexation.lastValuePeriod)).toBe(true);
  });

  it.each([
    // A Saturday.
    [EEconomicIndex.CDI, '2026-10-19', '2026-10-03', '2026-10-05'],
    [EEconomicIndex.IPCA, '2027-01-10', '2026-10-09', '2026-08-01'],
    [EEconomicIndex.IPCA, '2027-01-10', '2026-10-13', '2026-09-01'],
    // The Saturday before an anniversary on Sunday reads what Monday does.
    [EEconomicIndex.IPCA, '2027-01-11', '2026-10-10', '2026-09-01'],
    [EEconomicIndex.IPCA, '2027-01-15', '2027-01-14', '2026-12-01'],
  ])(
    'reads the %s of a maturity on %s, bought on %s, from %s',
    (index, maturity, investment, first) => {
      const indexation = under(index, maturity);
      const investmentDate = CalendarDate.of(investment);
      const [period] = indexation.periodsFrom(investmentDate);

      expect(
        indexation.firstValuePeriodFrom(investmentDate).start.toIsoString(),
      ).toBe(first);
      expect(
        period.valuePeriod.equals(
          indexation.firstValuePeriodFrom(investmentDate),
        ),
      ).toBe(true);
    },
  );

  it('pairs a day only with a rate, and a month only with a variation', () => {
    const maturityDate = CalendarDate.of('2026-02-15');
    const invariant = expect.objectContaining({
      code: EAppErrorCode.OFFER_REMUNERATION_INVARIANT,
    });
    expect(() => DailyIndexation.of(EEconomicIndex.IPCA, maturityDate)).toThrow(
      invariant,
    );
    expect(() =>
      MonthlyIndexation.of(EEconomicIndex.CDI, maturityDate, 1),
    ).toThrow(invariant);
  });

  it('compares the index, the maturity and the contract', () => {
    const ipca = under(EEconomicIndex.IPCA, '2026-02-15');
    expect(ipca.equals(under(EEconomicIndex.IPCA, '2026-02-15'))).toBe(true);
    expect(ipca.equals(under(EEconomicIndex.IPCA, '2026-02-16'))).toBe(false);
    expect(ipca.equals(under(EEconomicIndex.CDI, '2026-02-15'))).toBe(false);
    expect(
      under(EEconomicIndex.CDI, '2026-02-15').equals(
        under(EEconomicIndex.SELIC, '2026-02-15'),
      ),
    ).toBe(false);
  });
});
