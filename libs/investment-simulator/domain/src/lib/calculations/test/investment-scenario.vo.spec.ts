import {
  CalendarDate,
  CalendarDateRange,
  EAppErrorCode,
  Money,
  UtcInstant,
} from '@investflow/shared-domain';
import { EEconomicIndex } from '../../curves/economic-index.enum';
import { Curve } from '../../curves/curve.aggregate';
import { CurveInterval } from '../../curves/curve-interval.vo';
import { IndexValue } from '../../curves/index-value.vo';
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

function curve(index: EEconomicIndex) {
  return Curve.create(
    {
      ownerId: null,
      name: 'Scenario',
      index,
      intervals: [
        CurveInterval.create(
          CalendarDateRange.of(
            CalendarDate.of('2026-01-01'),
            CalendarDate.of('2026-01-31'),
          ),
          IndexValue.of('0.01'),
        ),
      ],
    },
    UtcInstant.ofIso('2026-01-01T00:00:00Z'),
  ).value;
}

function create(
  remuneration: RemunerationTerms,
  curve: Curve | null,
  dates: { start?: string; end?: string } = {},
  principal = Money.of('1000'),
  titleType = ETitleType.CDB,
) {
  return InvestmentScenario.create({
    principal,
    investmentDate: CalendarDate.of(dates.start ?? '2026-01-02'),
    maturityDate: CalendarDate.of(dates.end ?? '2026-01-06'),
    titleType,
    remuneration,
    curve,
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
    expect(create(fixedRate(), null, dates).error).toEqual(
      expect.objectContaining({
        code: EAppErrorCode.INVESTMENT_DATE_NOT_BUSINESS_DAY,
        metadata: { field, date },
      }),
    );
  });

  it('reports a missing curve before a date that is not a business day', () => {
    expect(
      create(percentageOf(EEconomicIndex.CDI), null, { start: '2026-01-03' })
        .error.code,
    ).toBe(EAppErrorCode.INVESTMENT_CURVE_REQUIRED);
  });

  it.each(['0', '-1'])('rejects a principal of %s', (amount) => {
    expect(create(fixedRate(), null, {}, Money.of(amount)).error.code).toBe(
      EAppErrorCode.INVESTMENT_PRINCIPAL_INVALID,
    );
  });

  it('rejects a principal outside BRL', () => {
    expect(
      create(fixedRate(), null, {}, Money.of('1000', 'USD')).error.code,
    ).toBe(EAppErrorCode.INVESTMENT_PRINCIPAL_INVALID);
  });

  it.each([ETitleType.LCI, ETitleType.LCA])(
    'requires %s to mature at least six months after the investment',
    (titleType) => {
      const at = (end: string) =>
        create(
          fixedRate(),
          null,
          { start: '2026-09-01', end },
          undefined,
          titleType,
        );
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
    expect(create(fixedRate(), null, { end: '2026-01-05' }).isOk()).toBe(true);
  });

  it.each([
    ['2026-01-06', '2026-01-06'],
    ['2026-01-07', '2026-01-06'],
  ])('rejects investing on %s for maturity %s', (start, end) => {
    expect(create(fixedRate(), null, { start, end }).error.code).toBe(
      EAppErrorCode.INVESTMENT_PERIOD_INVALID,
    );
  });

  it('pairs each remuneration with the curve of its own index only', () => {
    const remunerations = [
      percentageOf(EEconomicIndex.CDI),
      percentageOf(EEconomicIndex.SELIC),
      indexPlus(EEconomicIndex.IPCA),
    ];
    for (const remuneration of remunerations) {
      const { index } = remuneration;
      expect(create(remuneration, curve(index), LONG_TERM).isOk()).toBe(true);
      expect(create(remuneration, null, LONG_TERM).error.code).toBe(
        EAppErrorCode.INVESTMENT_CURVE_REQUIRED,
      );
      for (const { index: otherIndex } of remunerations.filter(
        (other) => other.index !== index,
      )) {
        expect(
          create(remuneration, curve(otherIndex), LONG_TERM).error.code,
        ).toBe(EAppErrorCode.INVESTMENT_CURVE_INCOMPATIBLE);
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
      const ipca = curve(EEconomicIndex.IPCA);
      const at = (end: string) =>
        create(
          indexPlus(EEconomicIndex.IPCA),
          ipca,
          { start: '2026-08-31', end },
          undefined,
          titleType,
        );
      const minimum = CalendarDate.of(minimumMaturityDate);

      const error = at(minimum.addDays(-1).toIsoString()).error;
      expect(error.code).toBe(EAppErrorCode.INVESTMENT_TERM_TOO_SHORT);
      expect(error.metadata).toEqual({ titleType, minimumMaturityDate });
      expect(at(minimumMaturityDate).isOk()).toBe(true);
    },
  );

  it('rejects a curve for a fixed rate', () => {
    expect(create(fixedRate(), curve(EEconomicIndex.CDI)).error.code).toBe(
      EAppErrorCode.INVESTMENT_CURVE_INCOMPATIBLE,
    );
  });

  it('rejects a deleted curve', () => {
    const deleted = curve(EEconomicIndex.CDI).delete(
      UtcInstant.ofIso('2026-10-06T12:00:00Z'),
    );
    expect(create(percentageOf(EEconomicIndex.CDI), deleted).error.code).toBe(
      EAppErrorCode.INVESTMENT_CURVE_UNAVAILABLE,
    );
  });
});
