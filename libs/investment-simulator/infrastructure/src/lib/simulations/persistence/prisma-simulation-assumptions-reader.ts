import { Injectable } from '@nestjs/common';
import {
  RemunerationCodec,
  SimulationAssumptionsReader,
} from '@investflow/investment-simulator-application';
import {
  EEconomicIndex,
  ETitleType,
  SimulationAssumptions,
} from '@investflow/investment-simulator-domain';
import { CalendarDate, Result } from '@investflow/shared-domain';
import { PrismaService } from '@investflow/shared-infrastructure';
import {
  EconomicIndex as PersistedEconomicIndex,
  Prisma,
} from '@prisma/client';
import { PrismaCurveRepository } from '../../curves/persistence/prisma-curve.repository';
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
  curve: { select: { index: true, intervals: lastDate } },
  forecast: { select: { index: true, ownerId: true, surveyEndDate: true } },
} satisfies Prisma.SimulationSelect;

type SimulationAssumptionsRecord = Prisma.SimulationGetPayload<{
  select: typeof assumptionsSelect;
}>;

type CurveRecord = NonNullable<SimulationAssumptionsRecord['curve']>;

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
        const indexes = new Set(
          records.flatMap(({ forecast }) => (forecast ? [forecast.index] : [])),
        );
        const published = indexes.size
          ? await this.prisma.client.curve.findMany({
              where: PrismaCurveRepository.publishedCurvesWhere([...indexes]),
              select: assumptionsSelect.curve.select,
            })
          : [];
        const publishedCurves = new Map(
          published.map((curve) => [curve.index, curve]),
        );
        return new Map(
          records.map((record) => [
            record.id,
            this.toDomain(record, publishedCurves),
          ]),
        );
      },
      (cause) => new SimulationQueryError(cause),
    );
  }

  private toDomain(
    { offer, curve, forecast }: SimulationAssumptionsRecord,
    publishedCurves: ReadonlyMap<PersistedEconomicIndex, CurveRecord>,
  ): SimulationAssumptions {
    const declared = forecast ? publishedCurves.get(forecast.index) : curve;
    return SimulationAssumptions.of({
      titleType: offer.titleType as ETitleType,
      remuneration: RemunerationCodec.decode({
        kind: offer.remunerationType,
        rate: offer.rateValue.toString(),
      }),
      maturityDate: CalendarDate.fromUtcDate(offer.maturityDate).value,
      indexValues: declared
        ? {
            index: declared.index as EEconomicIndex,
            lastDeclaredDate: CalendarDate.fromUtcDate(
              declared.intervals[0].endDate,
            ).value,
            forecast: forecast && {
              ownerId: forecast.ownerId,
              surveyEndDate:
                forecast.surveyEndDate &&
                CalendarDate.fromUtcDate(forecast.surveyEndDate).value,
            },
          }
        : null,
    });
  }
}
