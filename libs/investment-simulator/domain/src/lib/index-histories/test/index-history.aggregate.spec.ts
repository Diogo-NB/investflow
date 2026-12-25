import {
  CalendarDate,
  CalendarDateRange,
  EAppErrorCode,
  UtcInstant,
} from '@investflow/shared-domain';
import { IndexValueInterval } from '../index-value-interval.vo';
import { IndexHistory } from '../index-history.aggregate';
import { EEconomicIndex } from '../economic-index.enum';
import { IndexValue } from '../index-value.vo';

const LATER = UtcInstant.ofIso('2026-10-05T12:00:00Z');

function interval(start: string, end: string, value = '0.12') {
  return IndexValueInterval.create(
    CalendarDateRange.of(CalendarDate.of(start), CalendarDate.of(end)),
    IndexValue.of(value),
  );
}

describe('IndexHistory.applyPublishedValues', () => {
  const published = (date: string, value = '0.12') => ({
    referenceDate: CalendarDate.of(date),
    value: IndexValue.of(value),
  });

  function cdiIndexHistory() {
    return IndexHistory.reconstitute({
      id: 'history-1',
      index: EEconomicIndex.CDI,
      revision: 1,
      intervals: [interval('2026-09-17', '2026-10-30')],
    });
  }

  function rangesOf(history: IndexHistory) {
    return history.intervals.map(({ range, value }) => [
      range.start.toIsoString(),
      range.end.toIsoString(),
      value.value.toFixed(),
    ]);
  }

  it('moves the last end for an unchanged value', () => {
    const history = cdiIndexHistory();

    const result = history.applyPublishedValues(
      [published('2026-11-03')],
      LATER,
    );

    expect(result.isOk()).toBe(true);
    expect(rangesOf(history)).toEqual([['2026-09-17', '2026-11-03', '0.12']]);
  });

  it('closes the last interval the day before a new value and opens one', () => {
    const history = cdiIndexHistory();

    history.applyPublishedValues([published('2026-11-03', '0.13')], LATER);

    expect(rangesOf(history)).toEqual([
      ['2026-09-17', '2026-11-02', '0.12'],
      ['2026-11-03', '2026-11-03', '0.13'],
    ]);
  });

  it('merges consecutive equal values within one call', () => {
    const history = cdiIndexHistory();

    history.applyPublishedValues(
      [
        published('2026-11-03', '0.13'),
        published('2026-11-04', '0.13'),
        published('2026-11-05', '0.12'),
      ],
      LATER,
    );

    expect(rangesOf(history)).toEqual([
      ['2026-09-17', '2026-11-02', '0.12'],
      ['2026-11-03', '2026-11-04', '0.13'],
      ['2026-11-05', '2026-11-05', '0.12'],
    ]);
  });

  it('repeats the previous value over business days with nothing published', () => {
    const history = cdiIndexHistory();

    const result = history.applyPublishedValues(
      [published('2026-11-10', '0.13')],
      LATER,
    );

    expect(result.isOk()).toBe(true);
    expect(rangesOf(history)[0]).toEqual(['2026-09-17', '2026-11-09', '0.12']);
  });

  it('ignores dates up to the end, so a repeated event changes nothing', () => {
    const history = cdiIndexHistory();

    const result = history.applyPublishedValues(
      [published('2026-10-29', '0.5'), published('2026-10-30', '0.5')],
      LATER,
    );

    expect(result.isOk()).toBe(true);
    expect(rangesOf(history)).toEqual([['2026-09-17', '2026-10-30', '0.12']]);
    expect(history.revision).toBe(1);
    expect(history.getDomainEvents()).toEqual([]);
  });

  it('applies only the dates after the end', () => {
    const history = cdiIndexHistory();

    history.applyPublishedValues(
      [published('2026-10-30', '0.5'), published('2026-11-03', '0.13')],
      LATER,
    );

    expect(rangesOf(history)[1]).toEqual(['2026-11-03', '2026-11-03', '0.13']);
  });

  it('raises one event for all the values applied', () => {
    const history = cdiIndexHistory();

    history.applyPublishedValues(
      [published('2026-11-03'), published('2026-11-04', '0.13')],
      LATER,
    );

    expect(history.revision).toBe(2);
    const [event, ...others] = history.getDomainEvents();
    expect(event.eventType).toBe('PublishedIndexValuesApplied');
    expect(others).toEqual([]);
  });

  it('rejects a negative rate, changing nothing', () => {
    const history = cdiIndexHistory();

    const result = history.applyPublishedValues(
      [published('2026-11-03', '0.13'), published('2026-11-04', '-0.01')],
      LATER,
    );

    expect(result.error.code).toBe(EAppErrorCode.INVALID_INDEX_HISTORY);
    expect(rangesOf(history)).toEqual([['2026-09-17', '2026-10-30', '0.12']]);
    expect(history.revision).toBe(1);
  });

  describe('of a monthly index', () => {
    function ipcaIndexHistory() {
      return IndexHistory.reconstitute({
        id: 'history-1',
        index: EEconomicIndex.IPCA,
        revision: 1,
        intervals: [interval('2026-07-01', '2026-07-31', '0.0007')],
      });
    }

    it('covers the whole month of each value, including deflation', () => {
      const history = ipcaIndexHistory();

      const result = history.applyPublishedValues(
        [published('2026-08-01', '-0.0032'), published('2026-09-01', '0.0082')],
        LATER,
      );

      expect(result.isOk()).toBe(true);
      expect(rangesOf(history)).toEqual([
        ['2026-07-01', '2026-07-31', '0.0007'],
        ['2026-08-01', '2026-08-31', '-0.0032'],
        ['2026-09-01', '2026-09-30', '0.0082'],
      ]);
    });

    it('moves the end a whole month for an unchanged value', () => {
      const history = ipcaIndexHistory();

      history.applyPublishedValues([published('2026-08-01', '0.0007')], LATER);

      expect(rangesOf(history)).toEqual([
        ['2026-07-01', '2026-08-31', '0.0007'],
      ]);
    });

    it('takes any day of a month as that month', () => {
      const history = ipcaIndexHistory();

      history.applyPublishedValues([published('2026-08-15', '-0.0032')], LATER);

      expect(rangesOf(history)[1]).toEqual([
        '2026-08-01',
        '2026-08-31',
        '-0.0032',
      ]);
    });

    it('ignores the last month applied again', () => {
      const history = ipcaIndexHistory();

      history.applyPublishedValues([published('2026-07-01', '0.5')], LATER);

      expect(history.revision).toBe(1);
    });

    it.each(['0.0082', '0.0007'])(
      'rejects %s after a month with no value, changing nothing',
      (value) => {
        const history = ipcaIndexHistory();

        const result = history.applyPublishedValues(
          [published('2026-09-01', value)],
          LATER,
        );

        expect(result.error.code).toBe(EAppErrorCode.INDEX_HISTORY_GAP);
        expect(result.error.metadata).toMatchObject({
          start: '2026-08-01',
          end: '2026-08-31',
        });
        expect(rangesOf(history)).toEqual([
          ['2026-07-01', '2026-07-31', '0.0007'],
        ]);
      },
    );
  });
});
