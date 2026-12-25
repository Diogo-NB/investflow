import {
  CalendarDate,
  CalendarDateRange,
  EAppErrorCode,
  Money,
} from '@investflow/shared-domain';
import { EEconomicIndex } from '../../index-histories/economic-index.enum';
import { IndexValueInterval } from '../../index-histories/index-value-interval.vo';
import { IndexValue } from '../../index-histories/index-value.vo';
import {
  IndexValuesUsedBuilder,
  type PublishedIndexIntervals,
} from '../../index-values-used/index-values-used-builder.domain-service';
import {
  fixedRate,
  indexPlus,
  percentageOf,
} from '../../offers/terms/remuneration/test/remuneration-fixture';
import type { RemunerationTerms } from '../../offers/terms/remuneration/remuneration-terms.vo';
import { ETitleType } from '../../offers/title-type.enum';
import { InvestmentScenario } from '../investment-scenario.vo';

// Long enough for every remuneration of a CDB.
const LONG_TERM = { end: '2027-01-04' };

function publishedValues(index: EEconomicIndex): PublishedIndexIntervals {
  return {
    index,
    intervals: [
      IndexValueInterval.create(
        CalendarDateRange.of(
          CalendarDate.of('2026-01-01'),
          CalendarDate.of('2026-01-31'),
        ),
        IndexValue.of('0.01'),
      ),
    ],
  };
}

function create({
  remuneration,
  published = null,
  dates = {},
  principal = Money.of('1000'),
  titleType = ETitleType.CDB,
}: {
  remuneration: RemunerationTerms;
  published?: PublishedIndexIntervals | null;
  dates?: { start?: string; end?: string };
  principal?: Money;
  titleType?: ETitleType;
}) {
  return InvestmentScenario.create({
    principal,
    investmentDate: CalendarDate.of(dates.start ?? '2026-01-02'),
    maturityDate: CalendarDate.of(dates.end ?? '2026-01-06'),
    titleType,
    remuneration,
    indexValues:
      published &&
      IndexValuesUsedBuilder.build(published, {
        index: published.index,
        steps: [],
      }),
  });
}

describe('InvestmentScenario', () => {
  it.each([
    ['investmentDate', '2026-01-03', { start: '2026-01-03' }],
    ['maturityDate', '2026-01-10', { end: '2026-01-10' }],
    // Good Friday.
    [
      'investmentDate',
      '2026-04-03',
      { start: '2026-04-03', end: '2026-04-06' },
    ],
    ['maturityDate', '2026-04-03', { start: '2026-04-02', end: '2026-04-03' }],
  ])('rejects a %s that is not a business day', (field, date, dates) => {
    expect(create({ remuneration: fixedRate(), dates }).error).toEqual(
      expect.objectContaining({
        code: EAppErrorCode.INVESTMENT_DATE_NOT_BUSINESS_DAY,
        metadata: { field, date },
      }),
    );
  });

  it('reports missing index values before a date that is not a business day', () => {
    expect(
      create({
        remuneration: percentageOf(EEconomicIndex.CDI),
        dates: { start: '2026-01-03' },
      }).error.code,
    ).toBe(EAppErrorCode.INVESTMENT_INDEX_FORECAST_REQUIRED);
  });

  it.each(['0', '-1'])('rejects a principal of %s', (amount) => {
    expect(
      create({ remuneration: fixedRate(), principal: Money.of(amount) }).error
        .code,
    ).toBe(EAppErrorCode.INVESTMENT_PRINCIPAL_INVALID);
  });

  it('rejects a principal outside BRL', () => {
    expect(
      create({ remuneration: fixedRate(), principal: Money.of('1000', 'USD') })
        .error.code,
    ).toBe(EAppErrorCode.INVESTMENT_PRINCIPAL_INVALID);
  });

  it.each([ETitleType.LCI, ETitleType.LCA])(
    'requires %s to mature at least six months after the investment',
    (titleType) => {
      const at = (end: string) =>
        create({
          remuneration: fixedRate(),
          dates: { start: '2026-09-01', end },
          titleType,
        });
      const error = at('2027-02-28').error;
      expect(error.code).toBe(EAppErrorCode.INVESTMENT_TERM_TOO_SHORT);
      expect(error.metadata).toEqual({
        titleType,
        minimumMaturityDate: '2027-03-01',
      });
      expect(at('2027-03-01').isOk()).toBe(true);
    },
  );

  it('has no minimum term for a CDB', () => {
    expect(
      create({
        remuneration: fixedRate(),
        dates: { end: '2026-01-05' },
      }).isOk(),
    ).toBe(true);
  });

  it.each([
    ['2026-01-06', '2026-01-06'],
    ['2026-01-07', '2026-01-06'],
  ])('rejects investing on %s for maturity %s', (start, end) => {
    expect(
      create({ remuneration: fixedRate(), dates: { start, end } }).error.code,
    ).toBe(EAppErrorCode.INVESTMENT_PERIOD_INVALID);
  });

  it('pairs each remuneration with the values of its own index only', () => {
    const remunerations = [
      percentageOf(EEconomicIndex.CDI),
      percentageOf(EEconomicIndex.SELIC),
      indexPlus(EEconomicIndex.IPCA),
    ];
    for (const remuneration of remunerations) {
      const { index } = remuneration;
      expect(
        create({
          remuneration,
          published: publishedValues(index),
          dates: LONG_TERM,
        }).isOk(),
      ).toBe(true);
      expect(create({ remuneration, dates: LONG_TERM }).error.code).toBe(
        EAppErrorCode.INVESTMENT_INDEX_FORECAST_REQUIRED,
      );
      for (const { index: otherIndex } of remunerations.filter(
        (other) => other.index !== index,
      )) {
        expect(
          create({
            remuneration,
            published: publishedValues(otherIndex),
            dates: LONG_TERM,
          }).error.code,
        ).toBe(EAppErrorCode.INVESTMENT_INDEX_FORECAST_INCOMPATIBLE);
      }
    }
  });

  it.each([
    [ETitleType.CDB, '2027-08-31'],
    [ETitleType.LCA, '2027-08-31'],
    [ETitleType.LCI, '2029-08-31'],
  ])(
    'requires a longer term of %s when a price index updates it',
    (titleType, minimumMaturityDate) => {
      const ipca = publishedValues(EEconomicIndex.IPCA);
      const at = (end: string) =>
        create({
          remuneration: indexPlus(EEconomicIndex.IPCA),
          published: ipca,
          dates: { start: '2026-08-31', end },
          titleType,
        });
      const minimum = CalendarDate.of(minimumMaturityDate);

      const error = at(minimum.addDays(-1).toIsoString()).error;
      expect(error.code).toBe(EAppErrorCode.INVESTMENT_TERM_TOO_SHORT);
      expect(error.metadata).toEqual({ titleType, minimumMaturityDate });
      expect(at(minimumMaturityDate).isOk()).toBe(true);
    },
  );

  it('rejects index values for a fixed rate', () => {
    expect(
      create({
        remuneration: fixedRate(),
        published: publishedValues(EEconomicIndex.CDI),
      }).error.code,
    ).toBe(EAppErrorCode.INVESTMENT_INDEX_FORECAST_INCOMPATIBLE);
  });
});
