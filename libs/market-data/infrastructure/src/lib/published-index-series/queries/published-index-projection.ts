import { Prisma } from '@prisma/client';

export const PUBLISHED_INDEXES = [
  'CDI',
  'SELIC',
  'SELIC_TARGET',
  'USD_PTAX_SELL',
  'IPCA',
] as const;

export type PublishedIndexCode = (typeof PUBLISHED_INDEXES)[number];

// A rate per year is a fraction: 13.65% is 0.1365. So is the change over one
// month, whose reference date is the month's first day.
export type PublishedIndexValueUnit =
  | 'FRACTION_PER_YEAR'
  | 'FRACTION_PER_MONTH'
  | 'BRL_PER_USD';

export const UNITS_BY_PUBLISHED_INDEX: Readonly<
  Record<PublishedIndexCode, PublishedIndexValueUnit>
> = {
  CDI: 'FRACTION_PER_YEAR',
  SELIC: 'FRACTION_PER_YEAR',
  SELIC_TARGET: 'FRACTION_PER_YEAR',
  USD_PTAX_SELL: 'BRL_PER_USD',
  IPCA: 'FRACTION_PER_MONTH',
};

// 0.0025 is 0.25 percentage points of a rate per year or per month, or 0.25% of
// the previous value.
export type PublishedIndexChangeUnit =
  | 'FRACTION_PER_YEAR'
  | 'FRACTION_PER_MONTH'
  | 'FRACTION_OF_PREVIOUS_VALUE';

export interface PublishedIndexValueChange {
  readonly value: string;
  readonly unit: PublishedIndexChangeUnit;
}

// A percentage of a rate reads as if it were points of it, so rates change in
// percentage points and only prices in percent.
export function publishedIndexValueChange(
  index: PublishedIndexCode,
  previous: Prisma.Decimal,
  latest: Prisma.Decimal,
): PublishedIndexValueChange {
  const difference = latest.minus(previous);
  const unit = UNITS_BY_PUBLISHED_INDEX[index];
  return unit === 'BRL_PER_USD'
    ? {
        value: difference.dividedBy(previous).toFixed(),
        unit: 'FRACTION_OF_PREVIOUS_VALUE',
      }
    : { value: difference.toFixed(), unit };
}
