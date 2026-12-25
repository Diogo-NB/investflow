import {
  CalendarDate,
  CalendarDateRange,
  EAppErrorCode,
  UtcInstant,
} from '@investflow/shared-domain';
import { CurveInterval } from '../curve-interval.vo';
import { Curve } from '../curve.aggregate';
import { EEconomicIndex } from '../economic-index.enum';
import { IndexValue } from '../index-value.vo';

const LATER = UtcInstant.ofIso('2026-10-05T12:00:00Z');

function interval(start: string, end: string, value = '0.12') {
  return CurveInterval.create(
    CalendarDateRange.of(CalendarDate.of(start), CalendarDate.of(end)),
    IndexValue.of(value),
  );
}

describe('Curve.applyPublishedValues', () => {
  const published = (date: string, value = '0.12') => ({
    referenceDate: CalendarDate.of(date),
    value: IndexValue.of(value),
  });

  function cdiCurve() {
    return Curve.reconstitute({
      id: 'curve-1',
      index: EEconomicIndex.CDI,
      revision: 1,
      intervals: [interval('2026-09-17', '2026-10-30')],
    });
  }

  function rangesOf(curve: Curve) {
    return curve.intervals.map(({ range, value }) => [
      range.start.toIsoString(),
      range.end.toIsoString(),
      value.value.toFixed(),
    ]);
  }

  it('moves the last end for an unchanged value', () => {
    const curve = cdiCurve();

    const result = curve.applyPublishedValues([published('2026-11-03')], LATER);

    expect(result.isOk()).toBe(true);
    expect(rangesOf(curve)).toEqual([['2026-09-17', '2026-11-03', '0.12']]);
  });

  it('closes the last interval the day before a new value and opens one', () => {
    const curve = cdiCurve();

    curve.applyPublishedValues([published('2026-11-03', '0.13')], LATER);

    expect(rangesOf(curve)).toEqual([
      ['2026-09-17', '2026-11-02', '0.12'],
      ['2026-11-03', '2026-11-03', '0.13'],
    ]);
  });

  it('merges consecutive equal values within one call', () => {
    const curve = cdiCurve();

    curve.applyPublishedValues(
      [
        published('2026-11-03', '0.13'),
        published('2026-11-04', '0.13'),
        published('2026-11-05', '0.12'),
      ],
      LATER,
    );

    expect(rangesOf(curve)).toEqual([
      ['2026-09-17', '2026-11-02', '0.12'],
      ['2026-11-03', '2026-11-04', '0.13'],
      ['2026-11-05', '2026-11-05', '0.12'],
    ]);
  });

  it('repeats the previous value over business days with nothing published', () => {
    const curve = cdiCurve();

    const result = curve.applyPublishedValues(
      [published('2026-11-10', '0.13')],
      LATER,
    );

    expect(result.isOk()).toBe(true);
    expect(rangesOf(curve)[0]).toEqual(['2026-09-17', '2026-11-09', '0.12']);
  });

  it('ignores dates up to the end, so a repeated event changes nothing', () => {
    const curve = cdiCurve();

    const result = curve.applyPublishedValues(
      [published('2026-10-29', '0.5'), published('2026-10-30', '0.5')],
      LATER,
    );

    expect(result.isOk()).toBe(true);
    expect(rangesOf(curve)).toEqual([['2026-09-17', '2026-10-30', '0.12']]);
    expect(curve.revision).toBe(1);
    expect(curve.getDomainEvents()).toEqual([]);
  });

  it('applies only the dates after the end', () => {
    const curve = cdiCurve();

    curve.applyPublishedValues(
      [published('2026-10-30', '0.5'), published('2026-11-03', '0.13')],
      LATER,
    );

    expect(rangesOf(curve)[1]).toEqual(['2026-11-03', '2026-11-03', '0.13']);
  });

  it('raises one event for all the values applied', () => {
    const curve = cdiCurve();

    curve.applyPublishedValues(
      [published('2026-11-03'), published('2026-11-04', '0.13')],
      LATER,
    );

    expect(curve.revision).toBe(2);
    const [event, ...others] = curve.getDomainEvents();
    expect(event.eventType).toBe('CurvePublishedValuesApplied');
    expect(others).toEqual([]);
  });

  it('rejects a negative rate, changing nothing', () => {
    const curve = cdiCurve();

    const result = curve.applyPublishedValues(
      [published('2026-11-03', '0.13'), published('2026-11-04', '-0.01')],
      LATER,
    );

    expect(result.error.code).toBe(EAppErrorCode.INVALID_CURVE);
    expect(rangesOf(curve)).toEqual([['2026-09-17', '2026-10-30', '0.12']]);
    expect(curve.revision).toBe(1);
  });

  describe('of a monthly curve', () => {
    function ipcaCurve() {
      return Curve.reconstitute({
        id: 'curve-1',
        index: EEconomicIndex.IPCA,
        revision: 1,
        intervals: [interval('2026-07-01', '2026-07-31', '0.0007')],
      });
    }

    it('covers the whole month of each value, including deflation', () => {
      const curve = ipcaCurve();

      const result = curve.applyPublishedValues(
        [published('2026-08-01', '-0.0032'), published('2026-09-01', '0.0082')],
        LATER,
      );

      expect(result.isOk()).toBe(true);
      expect(rangesOf(curve)).toEqual([
        ['2026-07-01', '2026-07-31', '0.0007'],
        ['2026-08-01', '2026-08-31', '-0.0032'],
        ['2026-09-01', '2026-09-30', '0.0082'],
      ]);
    });

    it('moves the end a whole month for an unchanged value', () => {
      const curve = ipcaCurve();

      curve.applyPublishedValues([published('2026-08-01', '0.0007')], LATER);

      expect(rangesOf(curve)).toEqual([['2026-07-01', '2026-08-31', '0.0007']]);
    });

    it('takes any day of a month as that month', () => {
      const curve = ipcaCurve();

      curve.applyPublishedValues([published('2026-08-15', '-0.0032')], LATER);

      expect(rangesOf(curve)[1]).toEqual([
        '2026-08-01',
        '2026-08-31',
        '-0.0032',
      ]);
    });

    it('ignores the last month applied again', () => {
      const curve = ipcaCurve();

      curve.applyPublishedValues([published('2026-07-01', '0.5')], LATER);

      expect(curve.revision).toBe(1);
    });

    it.each(['0.0082', '0.0007'])(
      'rejects %s after a month with no value, changing nothing',
      (value) => {
        const curve = ipcaCurve();

        const result = curve.applyPublishedValues(
          [published('2026-09-01', value)],
          LATER,
        );

        expect(result.error.code).toBe(EAppErrorCode.CURVE_INTERVAL_GAP);
        expect(result.error.metadata).toMatchObject({
          start: '2026-08-01',
          end: '2026-08-31',
        });
        expect(rangesOf(curve)).toEqual([
          ['2026-07-01', '2026-07-31', '0.0007'],
        ]);
      },
    );
  });
});
