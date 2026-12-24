// Sets a bar series apart from a solid one by more than color.
export function ChartHatchPattern({
  id,
  stripeWidth = 2,
}: {
  readonly id: string;
  // Out of 4: thinner stripes make a series quieter.
  readonly stripeWidth?: number;
}) {
  return (
    <pattern
      id={id}
      width="4"
      height="4"
      patternUnits="userSpaceOnUse"
      patternTransform="rotate(45)"
    >
      <rect width="4" height="4" fill="var(--color-accent-soft)" />
      <rect width={stripeWidth} height="4" fill="var(--color-accent)" />
    </pattern>
  );
}
