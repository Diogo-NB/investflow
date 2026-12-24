// Sets a bar series apart from a solid one by more than color.
export function ChartHatchPattern({ id }: { readonly id: string }) {
  return (
    <pattern
      id={id}
      width="4"
      height="4"
      patternUnits="userSpaceOnUse"
      patternTransform="rotate(45)"
    >
      <rect width="4" height="4" fill="var(--color-accent-soft)" />
      <rect width="2" height="4" fill="var(--color-accent)" />
    </pattern>
  );
}
