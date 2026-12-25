import { RemunerationCodec } from '@investflow/investment-simulator-application';
import {
  EOfferScope,
  Offer,
  TitleTerms,
  RedemptionTerms,
  ETitleType,
} from '@investflow/investment-simulator-domain';
import { CalendarDate, UtcInstant } from '@investflow/shared-domain';
import { Offer as OfferRecord, Prisma } from '@prisma/client';

export class OfferMapper {
  static toDomain(record: OfferRecord): Offer {
    return Offer.reconstitute({
      id: record.id,
      ownerId: record.ownerId,
      name: record.name,
      terms: TitleTerms.reconstitute({
        titleType: record.titleType as ETitleType,
        issuerName: record.issuerName,
        maturityDate: CalendarDate.fromUtcDate(record.maturityDate).value,
        redemptionTerms: RedemptionTerms.create(record.redemptionType),
        remunerationTerms: RemunerationCodec.decode({
          kind: record.remunerationType,
          rate: record.rateValue.toString(),
        }),
      }),
      revision: record.revision,
      termsRevision: record.termsRevision,
      scope: record.scope as EOfferScope,
      basedOnOfferId: record.basedOnOfferId,
      deletedAt: record.deletedAt
        ? UtcInstant.fromDate(record.deletedAt).value
        : null,
    });
  }

  static toPersistence(offer: Offer): Prisma.OfferUncheckedCreateInput {
    const remuneration = RemunerationCodec.encode(offer.remunerationTerms);
    return {
      id: offer.id,
      ownerId: offer.ownerId,
      titleType: offer.titleType,
      name: offer.name,
      issuerName: offer.issuerName,
      maturityDate: offer.maturityDate.toUtcDate(),
      redemptionType: offer.redemptionTerms.kind,
      remunerationType: remuneration.kind,
      rateValue: remuneration.rate,
      revision: offer.revision,
      termsRevision: offer.termsRevision,
      scope: offer.scope,
      basedOnOfferId: offer.basedOnOfferId,
      deletedAt: offer.deletedAt?.date ?? null,
    };
  }
}
