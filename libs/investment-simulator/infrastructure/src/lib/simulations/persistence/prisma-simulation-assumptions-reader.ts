import { Injectable } from '@nestjs/common';
import { SimulationAssumptionsReader } from '@investflow/investment-simulator-application';
import {
  EEconomicIndex,
  SimulationAssumptions,
} from '@investflow/investment-simulator-domain';
import { CalendarDate, Result } from '@investflow/shared-domain';
import { PrismaService } from '@investflow/shared-infrastructure';
import {
  EconomicIndex as PersistedEconomicIndex,
  Prisma,
} from '@prisma/client';
import { SimulationQueryError } from '../queries/simulation-query.error';

import {
  TitleTermsMapper,
  titleTermsSelect,
} from '../../offers/persistence/title-terms.mapper';

const assumptionsSelect = {
  id: true,
  offer: { select: { terms: { select: titleTermsSelect } } },
  ownTerms: { select: titleTermsSelect },
  forecast: { select: { index: true, ownerId: true, surveyEndDate: true } },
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
        const indexes = new Set(
          records.flatMap(({ forecast }) => (forecast ? [forecast.index] : [])),
        );
        const histories = indexes.size
          ? await this.prisma.client.indexHistory.findMany({
              where: { index: { in: [...indexes] } },
              select: {
                index: true,
                intervals: {
                  select: { endDate: true },
                  orderBy: { startDate: 'desc' },
                  take: 1,
                },
              },
            })
          : [];
        const lastPublishedDates = new Map(
          histories.map(({ index, intervals: [last] }) => [
            index,
            CalendarDate.fromUtcDate(last.endDate).value,
          ]),
        );
        return new Map(
          records.map((record) => [
            record.id,
            this.toDomain(record, lastPublishedDates),
          ]),
        );
      },
      (cause) => new SimulationQueryError(cause),
    );
  }

  private toDomain(
    record: SimulationAssumptionsRecord,
    lastPublishedDates: ReadonlyMap<PersistedEconomicIndex, CalendarDate>,
  ): SimulationAssumptions {
    const { forecast } = record;
    const terms = TitleTermsMapper.toDomain(
      TitleTermsMapper.ofSimulation(record),
    );
    const lastPublishedDate =
      forecast && lastPublishedDates.get(forecast.index);
    return SimulationAssumptions.of({
      titleType: terms.titleType,
      remuneration: terms.remunerationTerms,
      maturityDate: terms.maturityDate,
      indexValues:
        forecast && lastPublishedDate
          ? {
              index: forecast.index as EEconomicIndex,
              lastPublishedDate,
              forecast: {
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
