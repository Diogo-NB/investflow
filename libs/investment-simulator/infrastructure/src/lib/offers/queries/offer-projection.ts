import { Prisma } from '@prisma/client';
import {
  TitleTermsMapper,
  titleTermsSelect,
  type TitleTermsOutput,
} from '../persistence/title-terms.mapper';

// Shared by the offer queries and the simulation options, which show offers
// the same way.

export type OfferOrigin = 'SYSTEM' | 'OWN';

export interface OfferReference {
  readonly id: string;
  readonly name: string | null;
  readonly origin: OfferOrigin;
  readonly revision: number;
}

export interface OfferSummary extends OfferReference, TitleTermsOutput {}

export function visibleOfferWhere(viewerId: string): Prisma.OfferWhereInput {
  return {
    deletedAt: null,
    OR: [{ ownerId: null }, { ownerId: viewerId }],
  };
}

export const offerReferenceSelect = {
  id: true,
  name: true,
  ownerId: true,
  revision: true,
} satisfies Prisma.OfferSelect;

export const offerSummarySelect = {
  ...offerReferenceSelect,
  terms: { select: titleTermsSelect },
} satisfies Prisma.OfferSelect;

// By title type, system offers first, then the user's, each by the terms
// that identify it: the best rate of a remuneration first, then maturity.
export const offerSummaryOrder: Prisma.OfferOrderByWithRelationInput[] = [
  { terms: { titleType: 'asc' } },
  { ownerId: { sort: 'asc', nulls: 'first' } },
  { terms: { remunerationType: 'asc' } },
  { terms: { rateValue: 'desc' } },
  { terms: { maturityDate: 'asc' } },
  { id: 'asc' },
];

export type OfferSummaryRecord = Prisma.OfferGetPayload<{
  select: typeof offerSummarySelect;
}>;

export function toOfferReference(
  record: Prisma.OfferGetPayload<{ select: typeof offerReferenceSelect }>,
): OfferReference {
  return {
    id: record.id,
    name: record.name,
    origin: record.ownerId ? 'OWN' : 'SYSTEM',
    revision: record.revision,
  };
}

export function toOfferSummary(record: OfferSummaryRecord): OfferSummary {
  return {
    ...toOfferReference(record),
    ...TitleTermsMapper.toOutput(TitleTermsMapper.ofOffer(record)),
  };
}
