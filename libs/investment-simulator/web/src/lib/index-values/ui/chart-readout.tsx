import { usePlotArea } from 'recharts';

// The hovered value, drawn in the strip reserved above the plot: a floating
// tooltip near the axis would cover its labels.
export function ChartReadout({
  value,
  period,
}: {
  readonly value: string;
  readonly period: string;
}) {
  const plot = usePlotArea();
  if (!plot) return null;
  return (
    <text
      x={plot.x + plot.width}
      y={plot.y - 12}
      textAnchor="end"
      fontSize={13}
      fill="var(--color-fg)"
      className="tabular-nums"
    >
      <tspan fontWeight={600}>{value}</tspan>
      <tspan fill="var(--color-muted)"> · {period}</tspan>
    </text>
  );
}
