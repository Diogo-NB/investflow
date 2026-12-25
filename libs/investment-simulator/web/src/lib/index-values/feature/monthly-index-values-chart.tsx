import { useId } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  Tooltip,
  useActiveTooltipDataPoints,
  usePlotArea,
  useYAxisScale,
  XAxis,
  YAxis,
} from 'recharts';
import { formatMonth, formatShortMonth } from '../../dates/calendar-date';
import type { EconomicIndex } from '../../offers/models/offer-terms';
import { ChartHatchPattern } from '../../ui/chart-hatch-pattern';
import { ChartLegend, ChartLegendKey } from '../../ui/chart-legend';
import { formatIndexValue } from '../models/index-value-terms';
import type { IndexValueInterval } from '../models/index-value.types';
import { ChartReadout } from '../ui/chart-readout';
import {
  monthlyIndexValuesChartData,
  type MonthlyIndexValuesChartPoint,
} from '../utils/index-values-chart-data';

const TICK = { fill: 'var(--color-muted)', fontSize: 12 };

const percent = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });

function ActiveMonthReadout({ index }: { readonly index: EconomicIndex }) {
  const point = useActiveTooltipDataPoints<MonthlyIndexValuesChartPoint>()?.[0];
  if (!point) return null;
  const month = formatMonth(point.month);
  const period = {
    PUBLISHED: month,
    FORECAST: `${month} (previsão)`,
    HELD: `após ${formatShortMonth(point.interval.endDate.slice(0, 7))} (valor mantido)`,
  }[point.basis];
  return (
    <ChartReadout
      value={formatIndexValue(index, point.interval.value)}
      period={period}
    />
  );
}

// A line, not bars: the months past the end have no values of their own.
function HeldValueLine({
  value,
  share,
}: {
  readonly value: number;
  // The part of the plot's width, from the right, the line covers.
  readonly share: number;
}) {
  const plot = usePlotArea();
  const scale = useYAxisScale();
  const y = scale?.(value);
  if (!plot || y === undefined) return null;
  return (
    <line
      x1={plot.x + plot.width * (1 - share)}
      x2={plot.x + plot.width}
      y1={y}
      y2={y}
      stroke="var(--color-accent)"
      strokeWidth={2}
      strokeDasharray="6 4"
    />
  );
}

export function MonthlyIndexValuesChart({
  index,
  forecastLabel,
  intervals,
  forecastIntervals,
}: {
  readonly index: EconomicIndex;
  // Names the forecast in the legend and to screen readers.
  readonly forecastLabel: string;
  readonly intervals: readonly IndexValueInterval[];
  readonly forecastIntervals: readonly IndexValueInterval[];
}) {
  const hatchId = useId();
  const data = monthlyIndexValuesChartData(intervals, forecastIntervals);
  if (!data) return null;
  const labels = new Map(data.ticks.map((tick) => [tick.month, tick.label]));
  const hasForecast = forecastIntervals.length > 0;
  const hatch = `url(#${hatchId})`;
  // Gaps between hundreds of bars would be wider than the bars.
  const barGap = data.points.length > 60 ? 0 : '20%';
  return (
    <figure className="m-0 px-3 pt-4 pb-2 sm:px-6">
      <figcaption className="sr-only">
        Gráfico de barras da variação de cada mês
        {hasForecast &&
          `, com ${forecastLabel.toLowerCase()} em barras listradas`}
        , e uma linha tracejada para o último valor, que vale em diante; os
        valores exatos estão na tabela a seguir
      </figcaption>
      <BarChart
        responsive
        data={data.points as MonthlyIndexValuesChartPoint[]}
        className="h-72 w-full"
        // The top strip holds the hovered month's readout.
        margin={{ top: 32, right: 8, bottom: 0, left: 0 }}
        barCategoryGap={barGap}
      >
        <defs>
          <ChartHatchPattern id={hatchId} />
        </defs>
        <CartesianGrid vertical={false} stroke="var(--color-border)" />
        <XAxis
          dataKey="month"
          ticks={data.ticks.map((tick) => tick.month)}
          tickFormatter={(month: string) => labels.get(month) ?? ''}
          tick={TICK}
          tickLine={false}
          axisLine={{ stroke: 'var(--color-border)' }}
        />
        {/* A bar's length is its value, so the axis always includes zero. */}
        <YAxis
          domain={[(min: number) => Math.min(0, min), 'auto']}
          tickFormatter={(value: number) => `${percent.format(value)}%`}
          tick={TICK}
          tickLine={false}
          axisLine={false}
          width="auto"
        />
        <ReferenceLine y={0} stroke="var(--color-muted)" />
        <Tooltip
          content={() => null}
          cursor={{ fill: 'var(--color-border)' }}
        />
        <ActiveMonthReadout index={index} />
        {/* One stack, so either series takes the month's whole width.
            Recharts animates in JS, outside the reduced-motion CSS rule. */}
        <Bar
          dataKey="value"
          stackId="month"
          maxBarSize={24}
          fill="var(--color-accent)"
          activeBar={{ fill: 'var(--color-fg)' }}
          isAnimationActive={false}
        />
        <Bar
          dataKey="forecastValue"
          stackId="month"
          maxBarSize={24}
          fill={hatch}
          activeBar={{ fill: 'var(--color-fg)' }}
          isAnimationActive={false}
        />
        <HeldValueLine
          value={data.heldValue}
          share={data.heldMonths / data.points.length}
        />
      </BarChart>
      <ChartLegend>
        <ChartLegendKey label="Publicado">
          <rect x="4" width="8" height="12" fill="var(--color-accent)" />
        </ChartLegendKey>
        {hasForecast && (
          <ChartLegendKey label={forecastLabel}>
            <rect x="4" width="8" height="12" fill={hatch} />
          </ChartLegendKey>
        )}
        <ChartLegendKey label="Valor mantido">
          <line
            x2="16"
            y1="6"
            y2="6"
            stroke="var(--color-accent)"
            strokeWidth="2"
            strokeDasharray="6 4"
          />
        </ChartLegendKey>
      </ChartLegend>
    </figure>
  );
}
