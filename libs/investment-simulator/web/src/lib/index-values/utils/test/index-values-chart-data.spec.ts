import { dayNumber } from '../../../dates/calendar-date';
import type { IndexValueInterval } from '../../models/index-value.types';
import {
  indexValuesChartData,
  monthlyIndexValuesChartData,
} from '../index-values-chart-data';

const october: IndexValueInterval = {
  startDate: '2026-10-01',
  endDate: '2026-10-31',
  value: '0.12',
};
const november: IndexValueInterval = {
  startDate: '2026-11-01',
  endDate: '2026-11-30',
  value: '0.115',
};
describe('indexValuesChartData', () => {
  it('steps each interval up to the day after its end, then holds the last', () => {
    const data = indexValuesChartData([november, october], []);
    const point = (
      day: string,
      value: number | null,
      heldValue: number | null,
      interval: IndexValueInterval,
      basis = 'PUBLISHED',
    ) => ({
      day: dayNumber(day),
      value,
      forecastValue: null,
      heldValue,
      interval,
      basis,
    });

    expect(data?.points).toEqual([
      point('2026-10-01', 12, null, october),
      point('2026-11-01', 12, null, october),
      point('2026-11-01', 11.5, null, november),
      point('2026-12-01', 11.5, 11.5, november),
      // At least 31 days held: a sixth of 61 days is less.
      point('2027-01-01', null, 11.5, november, 'HELD'),
    ]);
    expect(data?.domain).toEqual([
      dayNumber('2026-10-01'),
      dayNumber('2027-01-01'),
    ]);
  });

  it('draws the forecast apart, from the end of the intervals to its own', () => {
    const data = indexValuesChartData([october], [november]);

    expect(
      data?.points.map(({ day, value, forecastValue, heldValue, basis }) => [
        day,
        value,
        forecastValue,
        heldValue,
        basis,
      ]),
    ).toEqual([
      [dayNumber('2026-10-01'), 12, null, null, 'PUBLISHED'],
      [dayNumber('2026-11-01'), 12, 12, null, 'PUBLISHED'],
      [dayNumber('2026-11-01'), null, 11.5, null, 'FORECAST'],
      [dayNumber('2026-12-01'), null, 11.5, 11.5, 'FORECAST'],
      [dayNumber('2027-01-01'), null, null, 11.5, 'HELD'],
    ]);
  });

  it('carries a step over the weekend and holiday before the next interval', () => {
    // 10-31 and 11-01 are a weekend, 11-02 a holiday.
    const untilFriday: IndexValueInterval = {
      startDate: '2026-10-26',
      endDate: '2026-10-30',
      value: '0.12',
    };
    const fromTuesday: IndexValueInterval = {
      startDate: '2026-11-03',
      endDate: '2026-11-30',
      value: '0.11',
    };
    const data = indexValuesChartData([untilFriday, fromTuesday], []);

    expect(data?.points.map((point) => [point.day, point.value])).toEqual([
      [dayNumber('2026-10-26'), 12],
      [dayNumber('2026-11-03'), 12],
      [dayNumber('2026-11-03'), 11],
      [dayNumber('2026-12-01'), 11],
      [dayNumber('2027-01-01'), null],
    ]);
  });

  it('labels months for short histories and years for long ones', () => {
    expect(indexValuesChartData([october, november], [])?.ticks).toEqual([
      { day: dayNumber('2026-10-01'), label: 'out/26' },
      { day: dayNumber('2026-11-01'), label: 'nov/26' },
      { day: dayNumber('2026-12-01'), label: 'dez/26' },
      { day: dayNumber('2027-01-01'), label: 'jan/27' },
    ]);

    const fiveYears = indexValuesChartData(
      [{ startDate: '2024-01-01', endDate: '2028-12-31', value: '0.1365' }],
      [],
    );
    expect(fiveYears?.ticks.map((tick) => tick.label)).toEqual([
      '2024',
      '2025',
      '2026',
      '2027',
      '2028',
      '2029',
    ]);
  });

  it('labels the first and last days of a history shorter than a month', () => {
    const data = indexValuesChartData(
      [{ startDate: '2026-10-05', endDate: '2026-10-20', value: '0.12' }],
      [],
    );

    expect(data?.ticks.map((tick) => tick.label)).toEqual(['05/10', '20/10']);
  });

  it('has nothing to plot without intervals', () => {
    expect(indexValuesChartData([], [])).toBeNull();
  });
});

describe('monthlyIndexValuesChartData', () => {
  const firstQuarter: IndexValueInterval = {
    startDate: '2026-01-01',
    endDate: '2026-03-31',
    value: '0.004',
  };
  const april: IndexValueInterval = {
    startDate: '2026-04-01',
    endDate: '2026-04-30',
    value: '-0.0025',
  };

  it('gives each covered month its value and leaves the held months empty', () => {
    const data = monthlyIndexValuesChartData([firstQuarter], [april]);

    expect(
      data?.points.map(({ month, value, forecastValue, basis }) => [
        month,
        value,
        forecastValue,
        basis,
      ]),
    ).toEqual([
      ['2026-01', 0.4, null, 'PUBLISHED'],
      ['2026-02', 0.4, null, 'PUBLISHED'],
      ['2026-03', 0.4, null, 'PUBLISHED'],
      ['2026-04', null, -0.25, 'FORECAST'],
      ['2026-05', null, null, 'HELD'],
      ['2026-06', null, null, 'HELD'],
    ]);
    expect(data?.heldMonths).toBe(2);
    expect(data?.heldValue).toBe(-0.25);
  });

  it('labels years on long histories', () => {
    const data = monthlyIndexValuesChartData(
      [{ startDate: '2024-01-01', endDate: '2028-12-31', value: '0.004' }],
      [],
    );

    // A sixth of 60 months is held.
    expect(data?.heldMonths).toBe(10);
    expect(data?.ticks.map((tick) => tick.month)).toEqual([
      '2024-01',
      '2025-01',
      '2026-01',
      '2027-01',
      '2028-01',
      '2029-01',
    ]);
  });

  it('has nothing to plot without intervals', () => {
    expect(monthlyIndexValuesChartData([], [])).toBeNull();
  });
});
