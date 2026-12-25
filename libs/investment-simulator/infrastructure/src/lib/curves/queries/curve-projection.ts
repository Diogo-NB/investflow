import { PUBLISHED_CURVE_NAMES } from '@investflow/investment-simulator-application';
import {
  EEconomicIndex,
  INDEX_VALUE_CONVENTIONS,
  IndexValue,
} from '@investflow/investment-simulator-domain';
import { CalendarDate } from '@investflow/shared-domain';
import {
  EconomicIndex as PersistedEconomicIndex,
  Prisma,
} from '@prisma/client';
import type { MarketForecastSummary } from '../../index-forecasts/queries/index-forecast-projection';

// Shared by the curve list and the simulation options, which show curves the
// same way.

export type CurveOrigin = 'SYSTEM' | 'OWN';

export interface CurveSummary {
  readonly id: string;
  readonly index: 'CDI' | 'SELIC' | 'IPCA';
  readonly name: string;
  readonly description: string | null;
  readonly origin: CurveOrigin;
  // What the market expects after its values. Null unless it is the curve with
  // the published values of its index.
  readonly marketForecast: MarketForecastSummary | null;
  readonly revision: number;
  // First and last covered dates; a curve has no gaps between them.
  readonly coverage: { readonly startDate: string; readonly endDate: string };
}

export interface HeldValueOutput {
  readonly value: string;
  readonly annualEquivalent: string;
}

// A user sees system curves and their own.
export function visibleCurveWhere(viewerId: string): Prisma.CurveWhereInput {
  return { deletedAt: null, OR: [{ ownerId: null }, { ownerId: viewerId }] };
}

export function isPublishedCurve({
  ownerId,
  index,
  name,
}: {
  readonly ownerId: string | null;
  readonly index: PersistedEconomicIndex;
  readonly name: string;
}): boolean {
  return (
    ownerId === null && name === PUBLISHED_CURVE_NAMES[EEconomicIndex[index]]
  );
}

export const curveSummarySelect = {
  id: true,
  index: true,
  name: true,
  description: true,
  ownerId: true,
  revision: true,
  intervals: {
    select: { startDate: true, endDate: true },
    orderBy: { startDate: 'asc' },
  },
} satisfies Prisma.CurveSelect;

// System curves first, then the user's, each by name.
export const curveSummaryOrder: Prisma.CurveOrderByWithRelationInput[] = [
  { index: 'asc' },
  { ownerId: { sort: 'asc', nulls: 'first' } },
  { name: 'asc' },
  { id: 'asc' },
];

type CurveSummaryRecord = Prisma.CurveGetPayload<{
  select: typeof curveSummarySelect;
}>;

export function toCurveSummary(
  record: CurveSummaryRecord,
  marketForecasts: ReadonlyMap<PersistedEconomicIndex, MarketForecastSummary>,
): CurveSummary {
  const first = record.intervals[0];
  const last = record.intervals[record.intervals.length - 1];
  return {
    id: record.id,
    index: record.index,
    name: record.name,
    description: record.description,
    origin: record.ownerId ? 'OWN' : 'SYSTEM',
    marketForecast: isPublishedCurve(record)
      ? (marketForecasts.get(record.index) ?? null)
      : null,
    revision: record.revision,
    coverage: {
      startDate: CalendarDate.fromUtcDate(first.startDate).value.toIsoString(),
      endDate: CalendarDate.fromUtcDate(last.endDate).value.toIsoString(),
    },
  };
}

export function toHeldValue(
  index: EEconomicIndex,
  value: IndexValue,
): HeldValueOutput {
  return {
    value: value.value.toFixed(),
    annualEquivalent: INDEX_VALUE_CONVENTIONS[index]
      .annualEquivalentOf(value)
      .toFixed(),
  };
}
