import {
  EEconomicIndex,
  ETitleType,
  IndexValuesVersion,
  SimulationResult,
} from '@investflow/investment-simulator-domain';
import { CalendarDate, InputFingerprint } from '@investflow/shared-domain';
import { Prisma } from '@prisma/client';

export const inputFingerprintSelect = {
  revision: true,
  investmentDate: true,
  offer: {
    select: {
      titleType: true,
      termsRevision: true,
      maturityDate: true,
      deletedAt: true,
    },
  },
  curve: {
    select: {
      valuesRevision: true,
      deletedAt: true,
      intervals: {
        select: { endDate: true },
        orderBy: { startDate: 'desc' },
        take: 1,
      },
    },
  },
  userForecast: {
    select: { index: true, valuesRevision: true, deletedAt: true },
  },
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
    userForecast,
  }: InputFingerprintRecord): InputFingerprint {
    const investmentDate = CalendarDate.fromUtcDate(storedDate).value;
    // As the calculation records it: with one premise deleted, none
    // counts.
    if (offer.deletedAt || curve?.deletedAt || userForecast?.deletedAt) {
      return SimulationResult.inputFingerprintFor({
        simulationRevision: revision,
        offer: null,
        indexValues: null,
        investmentDate,
      });
    }
    return SimulationResult.inputFingerprintFor({
      simulationRevision: revision,
      offer: {
        titleType: offer.titleType as ETitleType,
        termsRevision: offer.termsRevision,
        maturityDate: CalendarDate.fromUtcDate(offer.maturityDate).value,
      },
      indexValues: SimulationInputFingerprintMapper.indexValuesToDomain({
        curve,
        userForecast,
      }),
      investmentDate,
    });
  }

  private static indexValuesToDomain({
    curve,
    userForecast,
  }: Pick<
    InputFingerprintRecord,
    'curve' | 'userForecast'
  >): IndexValuesVersion | null {
    if (!curve) return null;
    return userForecast
      ? {
          kind: 'USER_FORECAST',
          valuesRevision: userForecast.valuesRevision,
          index: userForecast.index as EEconomicIndex,
          publishedThrough: CalendarDate.fromUtcDate(curve.intervals[0].endDate)
            .value,
        }
      : { kind: 'CURVE', valuesRevision: curve.valuesRevision };
  }
}
