import {
  ETitleType,
  SimulationResult,
} from '@investflow/investment-simulator-domain';
import { CalendarDate, InputFingerprint } from '@investflow/shared-domain';
import { Prisma } from '@prisma/client';

export const inputFingerprintSelect = {
  revision: true,
  investmentDate: true,
  curveId: true,
  forecastId: true,
  offer: { select: { titleType: true, termsRevision: true, deletedAt: true } },
  curve: { select: { valuesRevision: true, deletedAt: true } },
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
    curveId,
    forecastId,
    offer,
    curve,
    forecast,
  }: InputFingerprintRecord): InputFingerprint {
    return SimulationResult.inputFingerprintFor(
      {
        revision,
        investmentDate: CalendarDate.fromUtcDate(investmentDate).value,
        curveId,
        forecastId,
      },
      {
        offer: offer.deletedAt
          ? null
          : {
              titleType: offer.titleType as ETitleType,
              termsRevision: offer.termsRevision,
            },
        curve: curve?.deletedAt ? null : curve,
        forecast: forecast?.deletedAt ? null : forecast,
      },
    );
  }
}
