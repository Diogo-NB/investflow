import {
  RemunerationCodec,
  type EncodedRemuneration,
} from '@investflow/investment-simulator-application';
import {
  ETitleType,
  RedemptionTerms,
  TitleTerms,
} from '@investflow/investment-simulator-domain';
import { CalendarDate } from '@investflow/shared-domain';
import { Prisma } from '@prisma/client';

export const titleTermsSelect = {
  titleType: true,
  issuerName: true,
  maturityDate: true,
  redemptionType: true,
  remunerationType: true,
  rateValue: true,
} satisfies Prisma.TitleTermsSelect;

export type TitleTermsRecord = Prisma.TitleTermsGetPayload<{
  select: typeof titleTermsSelect;
}>;

export interface TitleTermsOutput {
  readonly titleType: `${ETitleType}`;
  readonly issuerName: string | null;
  readonly maturityDate: string;
  readonly redemptionTerms: { readonly kind: 'AT_MATURITY' | 'DAILY' };
  readonly remunerationTerms: EncodedRemuneration;
}

export class TitleTermsMapper {
  static ofOffer<T>({ terms }: { readonly terms: T | null }): T {
    if (terms === null) throw new Error('Offer without its title terms');
    return terms;
  }

  static ofSimulation<T>({
    offer,
    ownTerms,
  }: {
    readonly offer: { readonly terms: T | null } | null;
    readonly ownTerms: T | null;
  }): T {
    if (offer) return TitleTermsMapper.ofOffer(offer);
    if (ownTerms === null)
      throw new Error('Simulation without a title terms source');
    return ownTerms;
  }

  static toDomain(record: TitleTermsRecord): TitleTerms {
    return TitleTerms.reconstitute({
      titleType: record.titleType as ETitleType,
      issuerName: record.issuerName,
      maturityDate: CalendarDate.fromUtcDate(record.maturityDate).value,
      redemptionTerms: RedemptionTerms.create(record.redemptionType),
      remunerationTerms: RemunerationCodec.decode({
        kind: record.remunerationType,
        rate: record.rateValue.toFixed(),
      }),
    });
  }

  static toOutput(record: TitleTermsRecord): TitleTermsOutput {
    return {
      titleType: record.titleType,
      issuerName: record.issuerName,
      maturityDate: CalendarDate.fromUtcDate(
        record.maturityDate,
      ).value.toIsoString(),
      redemptionTerms: { kind: record.redemptionType },
      remunerationTerms: {
        kind: record.remunerationType,
        rate: record.rateValue.toFixed(),
      },
    };
  }

  static toPersistence(terms: TitleTerms) {
    const remuneration = RemunerationCodec.encode(terms.remunerationTerms);
    return {
      titleType: terms.titleType,
      issuerName: terms.issuerName,
      maturityDate: terms.maturityDate.toUtcDate(),
      redemptionType: terms.redemptionTerms.kind,
      remunerationType: remuneration.kind,
      rateValue: remuneration.rate,
    } satisfies Omit<
      Prisma.TitleTermsUncheckedCreateInput,
      'holderId' | 'offerId' | 'simulationId'
    >;
  }
}
