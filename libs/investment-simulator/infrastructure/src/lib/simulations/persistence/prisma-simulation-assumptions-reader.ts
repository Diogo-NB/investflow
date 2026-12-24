import { Injectable } from '@nestjs/common';
import {
  RemunerationCodec,
  SimulationAssumptionsReader,
} from '@investflow/investment-simulator-application';
import {
  EEconomicIndex,
  ETitleType,
  SimulationAssumptions,
  SimulationAssumptionsProps,
} from '@investflow/investment-simulator-domain';
import { CalendarDate, Result } from '@investflow/shared-domain';
import { PrismaService } from '@investflow/shared-infrastructure';
import { Prisma } from '@prisma/client';
import { SimulationQueryError } from '../queries/simulation-query.error';

const lastDate = {
  select: { endDate: true },
  orderBy: { startDate: 'desc' },
  take: 1,
} as const;

const assumptionsSelect = {
  id: true,
  offer: {
    select: {
      titleType: true,
      maturityDate: true,
      remunerationType: true,
      rateValue: true,
    },
  },
  curve: {
    select: {
      index: true,
      intervals: lastDate,
      forecastSurveyDate: true,
      forecastIntervals: lastDate,
    },
  },
  userForecastId: true,
} satisfies Prisma.SimulationSelect;

type SimulationAssumptionsRecord = Prisma.SimulationGetPayload<{
  select: typeof assumptionsSelect;
}>;

// Reads at most the ids asked for: one workspace, or one comparison.
@Injectable()
export class PrismaSimulationAssumptionsReader
  implements SimulationAssumptionsReader
{
  constructor(private readonly prisma: PrismaService) {}

  findOwned(
    ownerId: string,
    simulationIds: readonly string[],
  ): Promise<
    Result<ReadonlyMap<string, SimulationAssumptions>, SimulationQueryError>
  > {
    return Result.fromPromise(
      async () => {
        const records = await this.prisma.client.simulation.findMany({
          where: { id: { in: [...simulationIds] }, ownerId, deletedAt: null },
          select: assumptionsSelect,
        });
        return new Map(
          records.map((record) => [record.id, this.toDomain(record)]),
        );
      },
      (cause) => new SimulationQueryError(cause),
    );
  }

  private toDomain({
    offer,
    curve,
    userForecastId,
  }: SimulationAssumptionsRecord): SimulationAssumptions {
    return SimulationAssumptions.of({
      titleType: offer.titleType as ETitleType,
      remuneration: RemunerationCodec.decode({
        kind: offer.remunerationType,
        rate: offer.rateValue.toString(),
      }),
      maturityDate: CalendarDate.fromUtcDate(offer.maturityDate).value,
      curve: curve && !userForecastId ? this.curveToDomain(curve) : null,
      userForecast:
        curve && userForecastId
          ? {
              index: curve.index as EEconomicIndex,
              publishedThrough: CalendarDate.fromUtcDate(
                curve.intervals[0].endDate,
              ).value,
            }
          : null,
    });
  }

  private curveToDomain({
    index,
    intervals: [lastInterval],
    forecastSurveyDate,
    forecastIntervals: [lastForecast],
  }: NonNullable<
    SimulationAssumptionsRecord['curve']
  >): SimulationAssumptionsProps['curve'] {
    return {
      index: index as EEconomicIndex,
      lastDeclaredDate: CalendarDate.fromUtcDate(lastInterval.endDate).value,
      forecast:
        forecastSurveyDate && lastForecast
          ? {
              surveyDate: CalendarDate.fromUtcDate(forecastSurveyDate).value,
              end: CalendarDate.fromUtcDate(lastForecast.endDate).value,
            }
          : null,
    };
  }
}
