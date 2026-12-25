import {
  CalendarDate,
  CalendarDateRange,
  CalendarMonth,
  EAppErrorCode,
} from '@investflow/shared-domain';
import { IndexValueInterval } from '../../index-histories/index-value-interval.vo';
import { EEconomicIndex } from '../../index-histories/economic-index.enum';
import { IndexValue } from '../../index-histories/index-value.vo';
import { IndexValuesUsed } from '../index-values-used.vo';

function interval(start: string, end: string, value = '0.12') {
  return IndexValueInterval.create(
    CalendarDateRange.of(CalendarDate.of(start), CalendarDate.of(end)),
    IndexValue.of(value),
  );
}

const valuesUsedOf = ({
  published,
  expected = [],
  index = EEconomicIndex.CDI,
}: {
  readonly published: readonly IndexValueInterval[];
  readonly expected?: readonly IndexValueInterval[];
  readonly index?: EEconomicIndex;
}) => IndexValuesUsed.of({ index, published, repeated: null, expected });

const dayOf = (iso: string) =>
  CalendarDateRange.of(CalendarDate.of(iso), CalendarDate.of(iso));

const valueOn = (valuesUsed: IndexValuesUsed, date: string) =>
  valuesUsed.valueOver(dayOf(date)).value.value.toString();

const OCTOBER = interval('2026-10-01', '2026-10-31');

describe('IndexValuesUsed.valueOver', () => {
  it.each(['2026-10-01', '2026-10-15', '2026-10-31'])(
    'resolves covered reference %s, including both boundaries',
    (reference) => {
      expect(valueOn(valuesUsedOf({ published: [OCTOBER] }), reference)).toBe(
        '0.12',
      );
    },
  );

  it('reports absence before the first start', () => {
    const { error } = valuesUsedOf({ published: [OCTOBER] }).valueOver(
      dayOf('2026-09-30'),
    );

    expect(error.code).toBe(EAppErrorCode.INDEX_VALUE_COVERAGE_MISSING);
    expect(error.metadata).toEqual({
      missingRanges: [{ start: '2026-09-30', end: '2026-09-30' }],
    });
  });

  it.each(['2026-11-01', '2126-12-31'])(
    'holds the last value published after its end, at %s',
    (reference) => {
      const valuesUsed = valuesUsedOf({
        published: [
          interval('2026-10-01', '2026-10-15'),
          interval('2026-10-16', '2026-10-31', '0.11'),
        ],
      });

      expect(valueOn(valuesUsed, reference)).toBe('0.11');
    },
  );

  it('reads what is expected after the published values, then holds its last value', () => {
    const valuesUsed = valuesUsedOf({
      published: [OCTOBER],
      expected: [
        interval('2026-11-01', '2026-12-31', '0.11'),
        interval('2027-01-01', '2027-06-30', '0.09'),
      ],
    });

    expect(valueOn(valuesUsed, '2026-10-31')).toBe('0.12');
    expect(valueOn(valuesUsed, '2026-11-01')).toBe('0.11');
    expect(valueOn(valuesUsed, '2027-01-01')).toBe('0.09');
    expect(valueOn(valuesUsed, '2045-06-10')).toBe('0.09');
  });

  it('resolves monthly inflation, deflation and repeated monthly values', () => {
    const valuesUsed = valuesUsedOf({
      published: [
        interval('2024-02-01', '2024-02-29', '-0.004'),
        interval('2024-03-01', '2024-04-30', '0.003'),
      ],
      expected: [],
      index: EEconomicIndex.IPCA,
    });

    for (const reference of ['2024-02-01', '2024-02-15', '2024-02-29']) {
      expect(valueOn(valuesUsed, reference)).toBe('-0.004');
    }
    expect(valueOn(valuesUsed, '2024-04-30')).toBe('0.003');
    expect(valuesUsed.valueOver(dayOf('2024-01-01')).isErr()).toBe(true);
  });
});

describe('IndexValuesUsed.checkCoverage', () => {
  it('accepts periods with a value, published or held', () => {
    const valuesUsed = valuesUsedOf({
      published: [interval('2026-10-01', '2026-10-02', '0.10')],
    });

    expect(
      valuesUsed.checkCoverage(['2026-10-02', '2026-10-05'].map(dayOf)).isOk(),
    ).toBe(true);
  });

  it('reports periods in a row without a value as one gap', () => {
    const valuesUsed = valuesUsedOf({
      published: [
        interval('2026-10-05', '2026-10-06', '0.10'),
        interval('2026-10-07', '2026-10-30', '0.10'),
      ],
    });

    const { error } = valuesUsed.checkCoverage(
      ['2026-10-01', '2026-10-02', '2026-10-05', '2026-09-30'].map(dayOf),
    );

    expect(error.code).toBe(EAppErrorCode.INDEX_VALUE_COVERAGE_MISSING);
    expect(error.metadata).toEqual({
      missingRanges: [
        { start: '2026-10-01', end: '2026-10-02' },
        { start: '2026-09-30', end: '2026-09-30' },
      ],
    });
  });

  it('reports whole months without a variation', () => {
    const valuesUsed = valuesUsedOf({
      published: [interval('2026-09-01', '2026-10-31', '0.004')],
      expected: [],
      index: EEconomicIndex.IPCA,
    });

    const { error } = valuesUsed.checkCoverage(
      ['2026-07-01', '2026-08-01', '2026-09-01'].map(
        (month) => CalendarMonth.containing(CalendarDate.of(month)).days,
      ),
    );

    expect(error.metadata?.['missingRanges']).toEqual([
      { start: '2026-07-01', end: '2026-08-31' },
    ]);
  });
});
