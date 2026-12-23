import {
  ETitleType,
  SimulationResult,
} from '@investflow/investment-simulator-domain';
import { CalendarDate, InputFingerprint } from '@investflow/shared-domain';
import { Prisma } from '@prisma/client';

export const inputFingerprintSelect = {
  revision: true,
  investmentDate: true,
  offer: { select: { titleType: true, termsRevision: true, deletedAt: true } },
  curve: { select: { valuesRevision: true, deletedAt: true } },
} satisfies Prisma.SimulationSelect;

type InputFingerprintRecord = Prisma.SimulationGetPayload<{
  select: typeof inputFingerprintSelect;
}>;

// The fingerprint of the premises a simulation is at now, for every reader
// that says whether its result is current.
export class SimulationInputFingerprintMapper {
  static toDomain({
    revision,
    investmentDate: storedDate,
    offer,
    curve,
  }: InputFingerprintRecord): InputFingerprint {
    const investmentDate = CalendarDate.fromUtcDate(storedDate).value;
    // As the calculation records it: with either premise deleted, neither
    // counts.
    if (offer.deletedAt || curve?.deletedAt) {
      return SimulationResult.inputFingerprintFor({
        simulationRevision: revision,
        offer: null,
        curveValuesRevision: null,
        investmentDate,
      });
    }
    return SimulationResult.inputFingerprintFor({
      simulationRevision: revision,
      offer: {
        titleType: offer.titleType as ETitleType,
        termsRevision: offer.termsRevision,
      },
      curveValuesRevision: curve?.valuesRevision ?? null,
      investmentDate,
    });
  }
}
