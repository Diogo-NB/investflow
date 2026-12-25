import {
  ETitleType,
  SimulationResult,
} from '@investflow/investment-simulator-domain';
import { CalendarDate, InputFingerprint } from '@investflow/shared-domain';
import { Prisma } from '@prisma/client';
import {
  TitleTermsMapper,
  titleTermsSelect,
} from '../../offers/persistence/title-terms.mapper';

export const inputFingerprintSelect = {
  revision: true,
  investmentDate: true,
  forecastId: true,
  offer: {
    select: {
      terms: { select: titleTermsSelect },
      termsRevision: true,
      deletedAt: true,
    },
  },
  ownTerms: { select: titleTermsSelect },
  forecast: { select: { valuesRevision: true, deletedAt: true } },
} satisfies Prisma.SimulationSelect;

type InputFingerprintRecord = Prisma.SimulationGetPayload<{
  select: typeof inputFingerprintSelect;
}>;

// The fingerprint of the premises a simulation is at now, for every reader
// that says whether its result is current.
export class SimulationInputFingerprintMapper {
  static toDomain({
    revision,
    investmentDate,
    forecastId,
    offer,
    ownTerms,
    forecast,
  }: InputFingerprintRecord): InputFingerprint {
    return SimulationResult.inputFingerprintFor(
      {
        revision,
        investmentDate: CalendarDate.fromUtcDate(investmentDate).value,
        forecastId,
      },
      {
        offer:
          !offer || offer.deletedAt
            ? null
            : {
                titleType: TitleTermsMapper.ofOffer(offer)
                  .titleType as ETitleType,
                termsRevision: offer.termsRevision,
              },
        ownTerms: ownTerms && { titleType: ownTerms.titleType as ETitleType },
        forecast: forecast?.deletedAt ? null : forecast,
      },
    );
  }
}
