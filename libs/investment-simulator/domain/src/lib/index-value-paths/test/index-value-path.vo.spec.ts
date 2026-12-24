import {
  CalendarDate,
  CalendarDateRange,
  CalendarMonth,
  EAppErrorCode,
} from '@investflow/shared-domain';
import { CurveInterval } from '../../curves/curve-interval.vo';
import { EEconomicIndex } from '../../curves/economic-index.enum';
import { IndexValue } from '../../curves/index-value.vo';
import { IndexValuePath } from '../index-value-path.vo';

function interval(start: string, end: string, value = '0.12') {
  return CurveInterval.create(
    CalendarDateRange.of(CalendarDate.of(start), CalendarDate.of(end)),
    IndexValue.of(value),
  );
}

const pathOf = (
  published: readonly CurveInterval[],
  expected: readonly CurveInterval[] = [],
  index = EEconomicIndex.CDI,
) => IndexValuePath.of({ index, published, repeated: null, expected });

const dayOf = (iso: string) =>
  CalendarDateRange.of(CalendarDate.of(iso), CalendarDate.of(iso));

const valueOn = (path: IndexValuePath, date: string) =>
  path.valueOver(dayOf(date)).value.value.toString();

const OCTOBER = interval('2026-10-01', '2026-10-31');

describe('IndexValuePath.valueOver', () => {
  it.each(['2026-10-01', '2026-10-15', '2026-10-31'])(
    'resolves covered reference %s, including both boundaries',
    (reference) => {
      expect(valueOn(pathOf([OCTOBER]), reference)).toBe('0.12');
    },
  );

  it('reports absence before the first start', () => {
    const { error } = pathOf([OCTOBER]).valueOver(dayOf('2026-09-30'));

    expect(error.code).toBe(EAppErrorCode.INDEX_VALUE_COVERAGE_MISSING);
    expect(error.metadata).toEqual({
      missingRanges: [{ start: '2026-09-30', end: '2026-09-30' }],
    });
  });

  it.each(['2026-11-01', '2126-12-31'])(
    'holds the last value published after its end, at %s',
    (reference) => {
      const path = pathOf([
        interval('2026-10-01', '2026-10-15'),
        interval('2026-10-16', '2026-10-31', '0.11'),
      ]);

      expect(valueOn(path, reference)).toBe('0.11');
    },
  );

  it('reads what is expected after the published values, then holds its last value', () => {
    const path = pathOf(
      [OCTOBER],
      [
        interval('2026-11-01', '2026-12-31', '0.11'),
        interval('2027-01-01', '2027-06-30', '0.09'),
      ],
    );

    expect(valueOn(path, '2026-10-31')).toBe('0.12');
    expect(valueOn(path, '2026-11-01')).toBe('0.11');
    expect(valueOn(path, '2027-01-01')).toBe('0.09');
    expect(valueOn(path, '2045-06-10')).toBe('0.09');
  });

  it('resolves monthly inflation, deflation and repeated monthly values', () => {
    const path = pathOf(
      [
        interval('2024-02-01', '2024-02-29', '-0.004'),
        interval('2024-03-01', '2024-04-30', '0.003'),
      ],
      [],
      EEconomicIndex.IPCA,
    );

    for (const reference of ['2024-02-01', '2024-02-15', '2024-02-29']) {
      expect(valueOn(path, reference)).toBe('-0.004');
    }
    expect(valueOn(path, '2024-04-30')).toBe('0.003');
    expect(path.valueOver(dayOf('2024-01-01')).isErr()).toBe(true);
  });
});

describe('IndexValuePath.checkCoverage', () => {
  it('accepts periods with a value, published or held', () => {
    const path = pathOf([interval('2026-10-01', '2026-10-02', '0.10')]);

    expect(
      path.checkCoverage(['2026-10-02', '2026-10-05'].map(dayOf)).isOk(),
    ).toBe(true);
  });

  it('reports periods in a row without a value as one gap', () => {
    const path = pathOf([
      interval('2026-10-05', '2026-10-06', '0.10'),
      interval('2026-10-07', '2026-10-30', '0.10'),
    ]);

    const { error } = path.checkCoverage(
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
    const path = pathOf(
      [interval('2026-09-01', '2026-10-31', '0.004')],
      [],
      EEconomicIndex.IPCA,
    );

    const { error } = path.checkCoverage(
      ['2026-07-01', '2026-08-01', '2026-09-01'].map(
        (month) => CalendarMonth.containing(CalendarDate.of(month)).days,
      ),
    );

    expect(error.metadata?.['missingRanges']).toEqual([
      { start: '2026-07-01', end: '2026-08-31' },
    ]);
  });
});
