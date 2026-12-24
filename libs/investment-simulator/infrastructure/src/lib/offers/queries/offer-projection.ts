import type { RemunerationKind } from '@investflow/investment-simulator-application';
import type { ETitleType } from '@investflow/investment-simulator-domain';
import { CalendarDate } from '@investflow/shared-domain';
import { Prisma } from '@prisma/client';

// Shared by the offer queries and the simulation options, which show offers
// the same way.

export type OfferOrigin = 'SYSTEM' | 'OWN';

export interface OfferSummary {
  readonly id: string;
  readonly titleType: `${ETitleType}`;
  readonly name: string | null;
  readonly issuerName: string | null;
  readonly maturityDate: string;
  readonly redemptionTerms: { readonly kind: 'AT_MATURITY' | 'DAILY' };
  readonly remunerationTerms: {
    readonly kind: RemunerationKind;
    readonly rate: string;
  };
  readonly origin: OfferOrigin;
  readonly revision: number;
}

// The offers a user can choose: system offers and their own, in the catalog.
// A simulation's own terms are reached only through that simulation.
export function catalogOfferWhere(viewerId: string): Prisma.OfferWhereInput {
  return {
    deletedAt: null,
    scope: 'CATALOG',
    OR: [{ ownerId: null }, { ownerId: viewerId }],
  };
}

export const offerSummarySelect = {
  id: true,
  titleType: true,
  name: true,
  issuerName: true,
  maturityDate: true,
  redemptionType: true,
  remunerationType: true,
  rateValue: true,
  ownerId: true,
  revision: true,
} satisfies Prisma.OfferSelect;

// By title type, system offers first, then the user's, each by the terms
// that identify it: the best rate of a remuneration first, then maturity.
export const offerSummaryOrder: Prisma.OfferOrderByWithRelationInput[] = [
  { titleType: 'asc' },
  { ownerId: { sort: 'asc', nulls: 'first' } },
  { remunerationType: 'asc' },
  { rateValue: 'desc' },
  { maturityDate: 'asc' },
  { id: 'asc' },
];

export type OfferSummaryRecord = Prisma.OfferGetPayload<{
  select: typeof offerSummarySelect;
}>;

export function toOfferSummary(record: OfferSummaryRecord): OfferSummary {
  return {
    id: record.id,
    titleType: record.titleType,
    name: record.name,
    issuerName: record.issuerName,
    maturityDate: CalendarDate.fromUtcDate(
      record.maturityDate,
    ).value.toIsoString(),
    redemptionTerms: { kind: record.redemptionType },
    remunerationTerms: {
      kind: record.remunerationType,
      rate: record.rateValue.toFixed(),
    },
    origin: record.ownerId ? 'OWN' : 'SYSTEM',
    revision: record.revision,
  };
}
