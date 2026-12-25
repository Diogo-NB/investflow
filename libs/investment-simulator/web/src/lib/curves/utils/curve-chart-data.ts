import {
  dayNumber,
  formatIsoDate,
  formatShortMonth,
  lastDayOfMonth,
  nextDay,
} from '../../dates/calendar-date';
import type { CurveInterval } from '../models/curve.types';

export interface CurveChartPoint {
  readonly day: number;
  // Percent, for plotting only. The curve's own values, its forecast, and the
  // last value held onwards are drawn apart; the point where one gives way to
  // the next carries both, so the lines meet.
  readonly value: number | null;
  readonly forecastValue: number | null;
  readonly heldValue: number | null;
  // The interval the point belongs to; the readout shows its exact value.
  readonly interval: CurveInterval;
  // HELD is past the last end, where the last value holds.
  readonly basis: 'DECLARED' | 'FORECAST' | 'HELD';
}

// How the legend names the values before and after they are forecast.
export interface CurveChartLabels {
  readonly values: string;
  readonly forecast: string;
}

export interface CurveChartTick {
  readonly day: number;
  readonly label: string;
}

export interface CurveChartData {
  readonly points: readonly CurveChartPoint[];
  readonly ticks: readonly CurveChartTick[];
  readonly domain: readonly [number, number];
}

export interface MonthlyCurveChartPoint {
  // "YYYY-MM"
  readonly month: string;
  // Percent, for plotting only. Both are null past the last end, where no
  // month has a value of its own.
  readonly value: number | null;
  readonly forecastValue: number | null;
  readonly interval: CurveInterval;
  readonly basis: 'DECLARED' | 'FORECAST' | 'HELD';
}

export interface MonthlyCurveChartData {
  readonly points: readonly MonthlyCurveChartPoint[];
  readonly ticks: readonly { readonly month: string; readonly label: string }[];
  readonly heldMonths: number;
  // Percent.
  readonly heldValue: number;
}

function monthsBetween(firstMonth: string, lastMonth: string): string[] {
  const months: string[] = [];
  for (
    let month = firstMonth;
    month <= lastMonth;
    month = monthAfter(month, 1)
  ) {
    months.push(month);
  }
  return months;
}

// Roughly six to twelve labels, aligned to quarters or years.
function labeledMonths(months: readonly string[]) {
  const yearStep = Math.max(1, Math.ceil(months.length / 12 / 10));
  return months
    .filter((iso) => {
      const month = Number(iso.slice(5, 7));
      if (months.length <= 12) return true;
      if (months.length <= 36) return (month - 1) % 3 === 0;
      return month === 1 && Number(iso.slice(0, 4)) % yearStep === 0;
    })
    .map((iso) => ({
      month: iso,
      label: months.length > 36 ? iso.slice(0, 4) : formatShortMonth(iso),
    }));
}

function monthTicks(
  firstMonth: string,
  lastMonth: string,
  from: number,
  to: number,
): CurveChartTick[] {
  return labeledMonths(monthsBetween(firstMonth, lastMonth))
    .map(({ month, label }) => ({ day: dayNumber(`${month}-01`), label }))
    .filter((tick) => tick.day >= from && tick.day <= to);
}

function monthAfter(isoMonth: string, months: number): string {
  let month = isoMonth;
  for (let i = 0; i < months; i++) {
    month = nextDay(lastDayOfMonth(month)).slice(0, 7);
  }
  return month;
}

/**
 * Steps of the curve's values over time, its forecast included. Each interval's step runs until the
 * next one starts: days between them can only be weekends and holidays,
 * which have no value of their own. The last runs to the day after its end,
 * so a single-day interval still has width, and then on, held, by a sixth
 * of the span before it, at least 31 days.
 */
export function curveChartData(
  intervals: readonly CurveInterval[],
  forecastIntervals: readonly CurveInterval[] = [],
): CurveChartData | null {
  const sorted = [...intervals, ...forecastIntervals].sort((a, b) =>
    a.startDate.localeCompare(b.startDate),
  );
  const first = sorted[0];
  const last = sorted.at(-1);
  if (!first || !last) return null;

  const from = dayNumber(first.startDate);
  const afterEnd = dayNumber(last.endDate) + 1;
  const heldDays = Math.max(31, Math.round((afterEnd - from) / 6));
  const to = afterEnd + heldDays;

  const points: CurveChartPoint[] = [];
  sorted.forEach((interval, i) => {
    const value = Number(interval.value) * 100;
    const next = sorted[i + 1];
    const until = next
      ? dayNumber(next.startDate)
      : dayNumber(interval.endDate) + 1;
    const isForecast = i >= intervals.length;
    const point = {
      value: isForecast ? null : value,
      forecastValue: isForecast ? value : null,
      heldValue: null,
      interval,
      basis: isForecast ? 'FORECAST' : 'DECLARED',
    } as const;
    points.push({ ...point, day: dayNumber(interval.startDate) });
    points.push({
      ...point,
      day: until,
      forecastValue:
        isForecast || (next && i === intervals.length - 1) ? value : null,
      heldValue: next ? null : value,
    });
    if (next) return;
    points.push({
      day: to,
      value: null,
      forecastValue: null,
      heldValue: value,
      interval,
      basis: 'HELD',
    });
  });

  let ticks = monthTicks(
    first.startDate.slice(0, 7),
    // monthTicks drops the months past `to`.
    monthAfter(last.endDate.slice(0, 7), Math.ceil(heldDays / 28)),
    from,
    to,
  );
  if (ticks.length < 2) {
    ticks = [first.startDate, last.endDate].map((iso) => ({
      day: dayNumber(iso),
      label: formatIsoDate(iso).slice(0, 5),
    }));
  }

  return { points, ticks, domain: [from, to] };
}

/**
 * One point per month of a monthly curve, its forecast included: an interval
 * gives its value to each month it covers. After the last end come empty
 * months, a sixth of the span before them and at least two, to show the
 * value held.
 */
export function monthlyCurveChartData(
  intervals: readonly CurveInterval[],
  forecastIntervals: readonly CurveInterval[] = [],
): MonthlyCurveChartData | null {
  const points: MonthlyCurveChartPoint[] = [
    ...intervals.map((interval) => ({ interval, basis: 'DECLARED' as const })),
    ...forecastIntervals.map((interval) => ({
      interval,
      basis: 'FORECAST' as const,
    })),
  ]
    .sort((a, b) => a.interval.startDate.localeCompare(b.interval.startDate))
    .flatMap(({ interval, basis }) => {
      const value = Number(interval.value) * 100;
      return monthsBetween(
        interval.startDate.slice(0, 7),
        interval.endDate.slice(0, 7),
      ).map((month) => ({
        month,
        value: basis === 'DECLARED' ? value : null,
        forecastValue: basis === 'FORECAST' ? value : null,
        interval,
        basis,
      }));
    });
  const last = points.at(-1);
  if (!last) return null;

  const heldMonths = Math.max(2, Math.round(points.length / 6));
  const heldValue = Number(last.interval.value) * 100;
  for (let i = 1; i <= heldMonths; i++) {
    points.push({
      month: monthAfter(last.month, i),
      value: null,
      forecastValue: null,
      interval: last.interval,
      basis: 'HELD',
    });
  }
  return {
    points,
    ticks: labeledMonths(points.map((point) => point.month)),
    heldMonths,
    heldValue,
  };
}
