import { PUBLISHED_CURVE_NAMES } from '@investflow/investment-simulator-application';
import { EEconomicIndex } from '@investflow/investment-simulator-domain';
import { CalendarDate } from '@investflow/shared-domain';
import {
  EconomicIndex as PersistedEconomicIndex,
  Prisma,
} from '@prisma/client';

// Shared by the curve list and the simulation options, which show curves the
// same way.

export type CurveOrigin = 'SYSTEM' | 'OWN';

export interface CurveSummary {
  readonly id: string;
  readonly index: 'CDI' | 'SELIC' | 'IPCA';
  readonly name: string;
  readonly description: string | null;
  readonly origin: CurveOrigin;
  // Whether it is the one with the published values and the Focus survey, which
  // a simulation without another choice follows.
  readonly followsMarket: boolean;
  readonly revision: number;
  // First and last covered dates; a curve has no gaps between them.
  readonly coverage: { readonly startDate: string; readonly endDate: string };
  // What the market expects after the coverage, for the curves that have it.
  readonly forecast: {
    readonly surveyDate: string;
    readonly endDate: string;
  } | null;
}

// A user sees system curves and their own.
export function visibleCurveWhere(viewerId: string): Prisma.CurveWhereInput {
  return { deletedAt: null, OR: [{ ownerId: null }, { ownerId: viewerId }] };
}

export function followsMarket({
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
  forecastSurveyDate: true,
  forecastIntervals: {
    select: { endDate: true },
    orderBy: { startDate: 'desc' },
    take: 1,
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

export function toCurveSummary(record: CurveSummaryRecord): CurveSummary {
  const first = record.intervals[0];
  const last = record.intervals[record.intervals.length - 1];
  const [lastForecast] = record.forecastIntervals;
  return {
    id: record.id,
    index: record.index,
    name: record.name,
    description: record.description,
    origin: record.ownerId ? 'OWN' : 'SYSTEM',
    followsMarket: followsMarket(record),
    revision: record.revision,
    coverage: {
      startDate: CalendarDate.fromUtcDate(first.startDate).value.toIsoString(),
      endDate: CalendarDate.fromUtcDate(last.endDate).value.toIsoString(),
    },
    forecast:
      record.forecastSurveyDate && lastForecast
        ? {
            surveyDate: CalendarDate.fromUtcDate(
              record.forecastSurveyDate,
            ).value.toIsoString(),
            endDate: CalendarDate.fromUtcDate(
              lastForecast.endDate,
            ).value.toIsoString(),
          }
        : null,
  };
}
