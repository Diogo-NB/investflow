import {
  EEconomicIndex,
  ETitleType,
  IndexValuePath,
  IndexValuePathBuilder,
  SimulationResult,
} from '@investflow/investment-simulator-domain';
import { CalendarDate, InputFingerprint } from '@investflow/shared-domain';
import { PrismaService } from '@investflow/shared-infrastructure';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { CurveMapper } from '../../curves/persistence/curve.mapper';
import { PrismaCurveRepository } from '../../curves/persistence/prisma-curve.repository';
import { IndexForecastMapper } from '../../index-forecasts/persistence/index-forecast.mapper';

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
  forecastId: true,
} satisfies Prisma.SimulationSelect;

type InputFingerprintRecord = Prisma.SimulationGetPayload<{
  select: typeof inputFingerprintSelect;
}>;

// The fingerprint of the premises simulations are at now, for every reader that
// says whether their results are current.
@Injectable()
export class PrismaSimulationInputFingerprintReader {
  constructor(private readonly prisma: PrismaService) {}

  // Keyed by simulation id. Whatever the number of simulations, it reads the
  // forecasts they are on and the published values of their indexes once.
  async readFor(
    simulations: readonly InputFingerprintRecord[],
  ): Promise<ReadonlyMap<string, InputFingerprint>> {
    const paths = await this.pathsByForecastId(simulations);
    return new Map(
      simulations.map((simulation) => [
        simulation.id,
        this.toFingerprint(simulation, paths),
      ]),
    );
  }

  private async pathsByForecastId(
    simulations: readonly InputFingerprintRecord[],
  ): Promise<ReadonlyMap<string, IndexValuePath>> {
    const forecastIds = new Set(
      simulations.flatMap(({ forecastId }) => forecastId ?? []),
    );
    if (forecastIds.size === 0) return new Map();
    const forecasts = await this.prisma.client.indexForecast.findMany({
      where: { id: { in: [...forecastIds] }, deletedAt: null },
      select: {
        id: true,
        index: true,
        steps: {
          select: { startDate: true, value: true },
          orderBy: { startDate: 'asc' },
        },
      },
    });
    const curves = await this.prisma.client.curve.findMany({
      where: PrismaCurveRepository.publishedCurvesWhere([
        ...new Set(forecasts.map(({ index }) => index)),
      ]),
      select: {
        index: true,
        intervals: {
          select: { startDate: true, endDate: true, value: true },
          orderBy: { startDate: 'asc' },
        },
      },
    });
    const published = new Map(
      curves.map(({ index, intervals }) => [
        index,
        intervals.map(CurveMapper.intervalToDomain),
      ]),
    );
    return new Map(
      forecasts.flatMap(({ id, index: persisted, steps }) => {
        const index = persisted as EEconomicIndex;
        const intervals = published.get(persisted);
        if (!intervals) return [];
        const path = IndexValuePathBuilder.build(
          { index, intervals },
          { index, steps: steps.map(IndexForecastMapper.stepToDomain) },
        );
        return [[id, path] as const];
      }),
    );
  }

  private toFingerprint(
    {
      revision,
      investmentDate: storedDate,
      offer,
      curve,
      forecastId,
    }: InputFingerprintRecord,
    paths: ReadonlyMap<string, IndexValuePath>,
  ): InputFingerprint {
    const investmentDate = CalendarDate.fromUtcDate(storedDate).value;
    const path = forecastId ? paths.get(forecastId) : undefined;
    // As the calculation records it: with one premise missing, none counts.
    if (offer.deletedAt || curve?.deletedAt || (forecastId && !path)) {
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
      indexValues: path
        ? { kind: 'FORECAST', path }
        : curve && { kind: 'CURVE', valuesRevision: curve.valuesRevision },
      investmentDate,
    });
  }
}
