import type { ReactNode } from 'react';

export function ChartLegend({ children }: { readonly children: ReactNode }) {
  return (
    <ul className="m-0 flex list-none flex-wrap justify-center gap-x-4 gap-y-1 p-0 text-sm text-muted">
      {children}
    </ul>
  );
}

// The children draw the series' mark in a 16 by 12 box.
export function ChartLegendKey({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}) {
  return (
    <li className="flex items-center gap-1.5">
      <svg aria-hidden="true" width="16" height="12">
        {children}
      </svg>
      {label}
    </li>
  );
}
