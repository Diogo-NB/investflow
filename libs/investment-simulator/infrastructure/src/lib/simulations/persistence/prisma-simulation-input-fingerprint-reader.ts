import {
  EEconomicIndex,
  ETitleType,
  IndexValuesVersion,
  SimulationResult,
} from '@investflow/investment-simulator-domain';
import { CalendarDate, InputFingerprint } from '@investflow/shared-domain';
import { PrismaService } from '@investflow/shared-infrastructure';
import { Injectable } from '@nestjs/common';
import {
  EconomicIndex as PersistedEconomicIndex,
  Prisma,
} from '@prisma/client';
import { PrismaCurveRepository } from '../../curves/persistence/prisma-curve.repository';

export const inputFingerprintSelect = {
  id: true,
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
  curve: { select: { valuesRevision: true, deletedAt: true } },
  forecast: { select: { index: true, revision: true, deletedAt: true } },
} satisfies Prisma.SimulationSelect;

type InputFingerprintRecord = Prisma.SimulationGetPayload<{
  select: typeof inputFingerprintSelect;
}>;

// The fingerprint of the premises simulations are at now, for every reader that
// says whether their results are current.
@Injectable()
export class PrismaSimulationInputFingerprintReader {
  constructor(private readonly prisma: PrismaService) {}

  // Keyed by simulation id. One query, whatever the number of simulations.
  async readFor(
    simulations: readonly InputFingerprintRecord[],
  ): Promise<ReadonlyMap<string, InputFingerprint>> {
    const publishedThrough = await this.publishedThroughByIndex(simulations);
    return new Map(
      simulations.map((simulation) => [
        simulation.id,
        this.toFingerprint(simulation, publishedThrough),
      ]),
    );
  }

  private async publishedThroughByIndex(
    simulations: readonly InputFingerprintRecord[],
  ): Promise<ReadonlyMap<PersistedEconomicIndex, CalendarDate>> {
    const indexes = new Set(
      simulations.flatMap(({ forecast }) => (forecast ? [forecast.index] : [])),
    );
    if (indexes.size === 0) return new Map();
    const curves = await this.prisma.client.curve.findMany({
      where: PrismaCurveRepository.publishedCurvesWhere([...indexes]),
      select: {
        index: true,
        intervals: {
          select: { endDate: true },
          orderBy: { startDate: 'desc' },
          take: 1,
        },
      },
    });
    return new Map(
      curves.map(({ index, intervals: [last] }) => [
        index,
        CalendarDate.fromUtcDate(last.endDate).value,
      ]),
    );
  }

  private toFingerprint(
    {
      revision,
      investmentDate: storedDate,
      offer,
      curve,
      forecast,
    }: InputFingerprintRecord,
    publishedThrough: ReadonlyMap<PersistedEconomicIndex, CalendarDate>,
  ): InputFingerprint {
    const investmentDate = CalendarDate.fromUtcDate(storedDate).value;
    const lastPublishedDate = forecast && publishedThrough.get(forecast.index);
    // As the calculation records it: with one premise missing, none counts.
    if (
      offer.deletedAt ||
      curve?.deletedAt ||
      forecast?.deletedAt ||
      (forecast && !lastPublishedDate)
    ) {
      return SimulationResult.inputFingerprintFor({
        simulationRevision: revision,
        offer: null,
        indexValues: null,
        investmentDate,
      });
    }
    const indexValues: IndexValuesVersion | null =
      forecast && lastPublishedDate
        ? {
            kind: 'FORECAST',
            revision: forecast.revision,
            index: forecast.index as EEconomicIndex,
            publishedThrough: lastPublishedDate,
          }
        : curve && { kind: 'CURVE', valuesRevision: curve.valuesRevision };
    return SimulationResult.inputFingerprintFor({
      simulationRevision: revision,
      offer: {
        titleType: offer.titleType as ETitleType,
        termsRevision: offer.termsRevision,
        maturityDate: CalendarDate.fromUtcDate(offer.maturityDate).value,
      },
      indexValues,
      investmentDate,
    });
  }
}
