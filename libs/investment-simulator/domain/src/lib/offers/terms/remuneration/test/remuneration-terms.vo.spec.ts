import { CalendarDate, EAppErrorCode } from '@investflow/shared-domain';
import Decimal from 'decimal.js';
import { EEconomicIndex } from '../../../../index-histories/economic-index.enum';
import { fixedRate, indexPlus, percentageOf } from './remuneration-fixture';

const { CDI, SELIC, IPCA } = EEconomicIndex;
const INDEX_GROWTH = new Decimal('1.0005');

describe('RemunerationTerms', () => {
  it.each([
    // 1.06 ^ (1/252)
    ['a fixed rate', fixedRate('0.06').dailyGrowth, '1.000231252561'],
    // 1 + 0.0005 * 1.1
    [
      'a percentage of an index',
      percentageOf(CDI, '1.1').dailyGrowth(INDEX_GROWTH),
      '1.00055',
    ],
    // 1.0005 * 1.06 ^ (1/252)
    [
      'an index plus a rate',
      indexPlus(IPCA, '0.06').dailyGrowth(INDEX_GROWTH),
      '1.000731368187',
    ],
    // 1.0005 * 0.9842 ^ (1/252)
    [
      'an index less a rate',
      indexPlus(IPCA, '-0.0158').dailyGrowth(INDEX_GROWTH),
      '1.000436771388',
    ],
  ])('grows each day by %s', (_, growth, expected) => {
    expect(growth.toDecimalPlaces(12).toFixed()).toBe(expected);
  });

  it('pays exactly its index with no rate over it', () => {
    expect(indexPlus(SELIC, '0').dailyGrowth(INDEX_GROWTH)).toEqual(
      percentageOf(SELIC, '1').dailyGrowth(INDEX_GROWTH),
    );
  });

  it.each(['-1', '-1.5', 'NaN', 'Infinity', 'abc'])(
    'rejects %s as a rate over an index',
    (rate) => {
      expect(() => indexPlus(CDI, rate)).toThrow(
        expect.objectContaining({ code: EAppErrorCode.INVALID_RATE }),
      );
    },
  );

  it('pays no percentage of a variation', () => {
    expect(() => percentageOf(IPCA)).toThrow(
      expect.objectContaining({
        code: EAppErrorCode.OFFER_REMUNERATION_INVARIANT,
      }),
    );
  });

  it('follows its index until maturity, and none for a fixed rate', () => {
    const maturityDate = CalendarDate.of('2030-05-15');
    expect(indexPlus(IPCA).indexationUntil(maturityDate).index).toBe(IPCA);
    expect(fixedRate().indexationUntil()).toBeNull();
  });

  it('compares by index, form and numeric rate', () => {
    const terms = [
      fixedRate('1'),
      percentageOf(CDI, '1'),
      percentageOf(SELIC, '1'),
      indexPlus(CDI, '1'),
      indexPlus(CDI, '1.1'),
    ];
    const same = [
      fixedRate('1.0'),
      percentageOf(CDI, '1.0'),
      percentageOf(SELIC, '1.0'),
      indexPlus(CDI, '1.0'),
      indexPlus(CDI, '1.10'),
    ];
    terms.forEach((one, i) =>
      same.forEach((other, j) => expect(one.equals(other)).toBe(i === j)),
    );
  });
});
