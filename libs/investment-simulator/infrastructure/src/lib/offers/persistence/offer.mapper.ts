import { Offer } from '@investflow/investment-simulator-domain';
import { UtcInstant } from '@investflow/shared-domain';
import { Prisma } from '@prisma/client';
import { TitleTermsMapper, titleTermsSelect } from './title-terms.mapper';

export const offerInclude = {
  terms: { select: titleTermsSelect },
} satisfies Prisma.OfferInclude;

type OfferRecord = Prisma.OfferGetPayload<{ include: typeof offerInclude }>;

export class OfferMapper {
  static toDomain(record: OfferRecord): Offer {
    return Offer.reconstitute({
      id: record.id,
      ownerId: record.ownerId,
      name: record.name,
      terms: TitleTermsMapper.toDomain(TitleTermsMapper.ofOffer(record)),
      revision: record.revision,
      termsRevision: record.termsRevision,
      deletedAt: record.deletedAt
        ? UtcInstant.fromDate(record.deletedAt).value
        : null,
    });
  }

  static toPersistence(offer: Offer): Prisma.OfferUncheckedCreateInput {
    return {
      id: offer.id,
      ownerId: offer.ownerId,
      name: offer.name,
      revision: offer.revision,
      termsRevision: offer.termsRevision,
      deletedAt: offer.deletedAt?.date ?? null,
    };
  }
}
