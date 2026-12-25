import {
  EEconomicIndex,
  ETitleType,
  FoundPremises,
  SimulationResult,
} from '@investflow/investment-simulator-domain';
import { CalendarDate, InputFingerprint } from '@investflow/shared-domain';
import { PrismaService } from '@investflow/shared-infrastructure';
import { Injectable } from '@nestjs/common';
import {
  EconomicIndex as PersistedEconomicIndex,
  Prisma,
} from '@prisma/client';
import { CurveMapper } from '../../curves/persistence/curve.mapper';
import { PrismaCurveRepository } from '../../curves/persistence/prisma-curve.repository';
import { IndexForecastMapper } from '../../index-forecasts/persistence/index-forecast.mapper';

const curveValuesSelect = {
  index: true,
  valuesRevision: true,
  deletedAt: true,
  intervals: {
    select: { startDate: true, endDate: true, value: true },
    orderBy: { startDate: 'asc' },
  },
} satisfies Prisma.CurveSelect;

export const inputFingerprintSelect = {
  id: true,
  revision: true,
  investmentDate: true,
  curveId: true,
  forecastId: true,
  offer: {
    select: {
      titleType: true,
      termsRevision: true,
      maturityDate: true,
      deletedAt: true,
    },
  },
  curve: { select: curveValuesSelect },
  forecast: {
    select: {
      index: true,
      deletedAt: true,
      steps: {
        select: { startDate: true, value: true },
        orderBy: { startDate: 'asc' },
      },
    },
  },
} satisfies Prisma.SimulationSelect;

type InputFingerprintRecord = Prisma.SimulationGetPayload<{
  select: typeof inputFingerprintSelect;
}>;

type CurveValuesRecord = Prisma.CurveGetPayload<{
  select: typeof curveValuesSelect;
}>;

// The fingerprint of the premises simulations are at now, for every reader that
// says whether their results are current. It only finds them;
// SimulationResult decides what they mean.
@Injectable()
export class PrismaSimulationInputFingerprintReader {
  constructor(private readonly prisma: PrismaService) {}

  // Keyed by simulation id.
  async readFor(
    simulations: readonly InputFingerprintRecord[],
  ): Promise<ReadonlyMap<string, InputFingerprint>> {
    const published = await this.publishedCurves(
      new Set(simulations.flatMap(({ forecast }) => forecast?.index ?? [])),
    );
    return new Map(
      simulations.map((simulation) => [
        simulation.id,
        SimulationResult.inputFingerprintFor(
          {
            revision: simulation.revision,
            investmentDate: CalendarDate.fromUtcDate(simulation.investmentDate)
              .value,
            curveId: simulation.curveId,
            forecastId: simulation.forecastId,
          },
          this.toFoundPremises(simulation, published),
        ),
      ]),
    );
  }

  private async publishedCurves(
    indexes: ReadonlySet<PersistedEconomicIndex>,
  ): Promise<ReadonlyMap<PersistedEconomicIndex, CurveValuesRecord>> {
    if (indexes.size === 0) return new Map();
    const curves = await this.prisma.client.curve.findMany({
      where: PrismaCurveRepository.publishedCurvesWhere([...indexes]),
      select: curveValuesSelect,
    });
    return new Map(curves.map((curve) => [curve.index, curve]));
  }

  private toFoundPremises(
    { offer, curve: ownCurve, forecast }: InputFingerprintRecord,
    published: ReadonlyMap<PersistedEconomicIndex, CurveValuesRecord>,
  ): FoundPremises {
    const curve = forecast ? published.get(forecast.index) : ownCurve;
    return {
      offer: offer.deletedAt
        ? null
        : {
            titleType: offer.titleType as ETitleType,
            termsRevision: offer.termsRevision,
            maturityDate: CalendarDate.fromUtcDate(offer.maturityDate).value,
          },
      curve:
        curve && !curve.deletedAt
          ? {
              index: curve.index as EEconomicIndex,
              intervals: curve.intervals.map(CurveMapper.intervalToDomain),
              valuesRevision: curve.valuesRevision,
            }
          : null,
      forecast:
        forecast && !forecast.deletedAt
          ? {
              index: forecast.index as EEconomicIndex,
              steps: forecast.steps.map(IndexForecastMapper.stepToDomain),
            }
          : null,
    };
  }
}
