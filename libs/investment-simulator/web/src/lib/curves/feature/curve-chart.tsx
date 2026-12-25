import {
  CartesianGrid,
  Line,
  LineChart,
  Tooltip,
  useActiveTooltipDataPoints,
  XAxis,
  YAxis,
} from 'recharts';
import { formatIsoDate } from '../../dates/calendar-date';
import type { EconomicIndex } from '../../offers/models/offer-terms';
import { ChartLegend, ChartLegendKey } from '../../ui/chart-legend';
import { formatCurveValue } from '../models/curve-terms';
import type { CurveInterval } from '../models/curve.types';
import { ChartReadout } from '../ui/chart-readout';
import {
  curveChartData,
  type CurveChartPoint,
} from '../utils/curve-chart-data';

const TICK = { fill: 'var(--color-muted)', fontSize: 12 };

const percent = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });

function ActiveIntervalReadout({ index }: { readonly index: EconomicIndex }) {
  const point = useActiveTooltipDataPoints<CurveChartPoint>()?.[0];
  if (!point) return null;
  const { startDate, endDate, value } = point.interval;
  const dates =
    startDate === endDate
      ? formatIsoDate(startDate)
      : `${formatIsoDate(startDate)} a ${formatIsoDate(endDate)}`;
  const period = {
    PUBLISHED: dates,
    FORECAST: `${dates} (previsão)`,
    HELD: `após ${formatIsoDate(endDate)} (valor mantido)`,
  }[point.basis];
  return (
    <ChartReadout value={formatCurveValue(index, value)} period={period} />
  );
}

export function CurveChart({
  index,
  forecastLabel,
  intervals,
  forecastIntervals,
}: {
  readonly index: EconomicIndex;
  // Names the forecast in the legend and to screen readers.
  readonly forecastLabel: string;
  readonly intervals: readonly CurveInterval[];
  readonly forecastIntervals: readonly CurveInterval[];
}) {
  const data = curveChartData(intervals, forecastIntervals);
  if (!data) return null;
  const labels = new Map(data.ticks.map((tick) => [tick.day, tick.label]));
  return (
    <figure className="m-0 px-3 pt-4 pb-2 sm:px-6">
      <figcaption className="sr-only">
        Gráfico da taxa anual em cada intervalo
        {forecastIntervals.length > 0 &&
          `, com ${forecastLabel.toLowerCase()} pontilhada`}
        , com o último valor tracejado depois do fim porque vale em diante; os
        valores exatos estão na tabela a seguir
      </figcaption>
      <LineChart
        responsive
        data={data.points as CurveChartPoint[]}
        className="h-72 w-full"
        // The top strip holds the hovered interval's readout.
        margin={{ top: 32, right: 8, bottom: 0, left: 0 }}
      >
        <CartesianGrid vertical={false} stroke="var(--color-border)" />
        <XAxis
          dataKey="day"
          type="number"
          scale="linear"
          domain={data.domain as [number, number]}
          ticks={data.ticks.map((tick) => tick.day)}
          tickFormatter={(day: number) => labels.get(day) ?? ''}
          tick={TICK}
          tickLine={false}
          axisLine={{ stroke: 'var(--color-border)' }}
        />
        {/* A zero baseline would flatten the differences between rates. */}
        <YAxis
          domain={['auto', 'auto']}
          tickFormatter={(value: number) => `${percent.format(value)}%`}
          tick={TICK}
          tickLine={false}
          axisLine={false}
          width="auto"
        />
        <Tooltip
          content={() => null}
          cursor={{ stroke: 'var(--color-muted)' }}
        />
        <ActiveIntervalReadout index={index} />
        {/* Points come in steps, so straight segments draw each interval
            flat. Recharts animates in JS, outside the reduced-motion CSS
            rule. */}
        <Line
          dataKey="value"
          type="linear"
          stroke="var(--color-accent)"
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 4, fill: 'var(--color-accent)' }}
          isAnimationActive={false}
        />
        <Line
          dataKey="forecastValue"
          type="linear"
          stroke="var(--color-accent)"
          strokeWidth={2}
          strokeDasharray="2 3"
          dot={false}
          activeDot={{ r: 4, fill: 'var(--color-accent)' }}
          isAnimationActive={false}
        />
        <Line
          dataKey="heldValue"
          type="linear"
          stroke="var(--color-accent)"
          strokeWidth={2}
          strokeDasharray="6 4"
          dot={false}
          activeDot={{ r: 4, fill: 'var(--color-accent)' }}
          isAnimationActive={false}
        />
      </LineChart>
      <ChartLegend>
        {[
          { label: 'Publicado', dash: undefined },
          ...(forecastIntervals.length > 0
            ? [{ label: forecastLabel, dash: '2 3' }]
            : []),
          { label: 'Valor mantido', dash: '6 4' },
        ].map(({ label, dash }) => (
          <ChartLegendKey key={label} label={label}>
            <line
              x2="16"
              y1="6"
              y2="6"
              stroke="var(--color-accent)"
              strokeWidth="2"
              strokeDasharray={dash}
            />
          </ChartLegendKey>
        ))}
      </ChartLegend>
    </figure>
  );
}
