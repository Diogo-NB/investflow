import { useId } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from 'recharts';
import { formatMonth, formatShortMonth } from '../../dates/calendar-date';
import { formatMoney } from '../../decimals/format-decimal';
import { ChartHatchPattern } from '../../ui/chart-hatch-pattern';
import { ChartLegend, ChartLegendKey } from '../../ui/chart-legend';
import type { MonthlyBalance } from '../models/simulation.types';

interface Point {
  readonly month: string;
  // Plotting only; the tooltip shows the exact decimal strings. Together
  // they are the gross balance.
  readonly invested: number;
  readonly earnings: number;
  readonly source: MonthlyBalance;
}

const compactMoney = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  notation: 'compact',
  maximumFractionDigits: 1,
});

const TICK = { fill: 'var(--color-muted)', fontSize: 12 };

function BalanceTooltip({ active, payload }: TooltipContentProps) {
  const point = payload[0]?.payload as Point | undefined;
  if (!active || !point) return null;
  return (
    <div className="grid gap-0.5 rounded-control border border-border bg-surface px-3 py-2 text-sm tabular-nums">
      <p className="m-0 font-medium first-letter:uppercase">
        {formatMonth(point.month)}
      </p>
      <p className="m-0">
        Saldo bruto {formatMoney(point.source.closingGrossBalance)}
      </p>
      <p className="m-0 text-muted">
        Rendimento acumulado{' '}
        {formatMoney(point.source.accumulatedGrossEarnings)}
      </p>
    </div>
  );
}

export function MonthlyBalanceChart({
  months,
}: {
  readonly months: readonly MonthlyBalance[];
}) {
  const hatchId = useId();
  const points: Point[] = months.map((month) => {
    const earnings = Number(month.accumulatedGrossEarnings);
    return {
      month: month.month,
      invested: Number(month.closingGrossBalance) - earnings,
      earnings,
      source: month,
    };
  });
  const hatch = `url(#${hatchId})`;
  return (
    <figure className="m-0 border-t border-border px-3 pt-4 pb-2 sm:px-6">
      <figcaption className="sr-only">
        Gráfico de barras do saldo bruto no fim de cada mês, dividido entre o
        valor aplicado, listrado, e o rendimento acumulado, liso; os valores
        exatos estão na tabela a seguir
      </figcaption>
      <BarChart
        responsive
        data={points}
        className="h-64 w-full"
        margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
        // Gaps between hundreds of bars would be wider than the bars.
        barCategoryGap={months.length > 60 ? 0 : '20%'}
      >
        <defs>
          <ChartHatchPattern id={hatchId} />
        </defs>
        <CartesianGrid vertical={false} stroke="var(--color-border)" />
        <XAxis
          dataKey="month"
          tickFormatter={formatShortMonth}
          tick={TICK}
          tickLine={false}
          axisLine={{ stroke: 'var(--color-border)' }}
          minTickGap={16}
        />
        {/* A bar's length is its value, so the axis starts at zero. */}
        <YAxis
          tickFormatter={(value: number) => compactMoney.format(value)}
          tick={TICK}
          tickLine={false}
          axisLine={false}
          width="auto"
        />
        <Tooltip
          content={BalanceTooltip}
          cursor={{ fill: 'var(--color-border)' }}
        />
        {/* Recharts animates in JS, outside the reduced-motion CSS rule. */}
        {/* Recharts animates in JS, outside the reduced-motion CSS rule. */}
        <Bar
          dataKey="invested"
          stackId="balance"
          maxBarSize={24}
          fill={hatch}
          activeBar={{ fill: 'var(--color-muted)' }}
          isAnimationActive={false}
        />
        <Bar
          dataKey="earnings"
          stackId="balance"
          maxBarSize={24}
          fill="var(--color-accent)"
          activeBar={{ fill: 'var(--color-fg)' }}
          isAnimationActive={false}
        />
      </BarChart>
      <ChartLegend>
        <ChartLegendKey label="Valor aplicado">
          <rect x="4" width="8" height="12" fill={hatch} />
        </ChartLegendKey>
        <ChartLegendKey label="Rendimento acumulado">
          <rect x="4" width="8" height="12" fill="var(--color-accent)" />
        </ChartLegendKey>
      </ChartLegend>
    </figure>
  );
}
