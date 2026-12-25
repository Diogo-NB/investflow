import { Injectable } from '@nestjs/common';
import { QueryHandler } from '@investflow/shared-application';
import { CalendarDate, Result } from '@investflow/shared-domain';
import { PrismaService } from '@investflow/shared-infrastructure';
import {
  type ForecastSurveyOutput,
  type IndexForecastOrigin,
  toSurveyOutput,
  visibleForecastWhere,
} from './index-forecast-projection';
import { IndexForecastQueryError } from './index-forecast-query.error';

export interface ListIndexForecastsQuery {
  readonly viewerId: string;
  readonly index?: 'CDI' | 'SELIC' | 'IPCA';
}

export interface IndexForecastListItem {
  readonly id: string;
  readonly index: 'CDI' | 'SELIC' | 'IPCA';
  readonly name: string;
  // SYSTEM for the market's, which nobody can change.
  readonly origin: IndexForecastOrigin;
  readonly revision: number;
  readonly stepCount: number;
  // The market survey it came from; null on a user's, and before the first one.
  readonly survey: ForecastSurveyOutput | null;
  // The value of every later date. Null without steps, when the last published
  // value holds.
  readonly lastStep: {
    readonly startDate: string;
    readonly value: string;
  } | null;
}

// Each index's market forecast first.
export type ListIndexForecastsOutput = readonly IndexForecastListItem[];

@Injectable()
export class ListIndexForecastsQueryHandler
  implements QueryHandler<ListIndexForecastsQuery, ListIndexForecastsOutput>
{
  constructor(private readonly prisma: PrismaService) {}

  execute({
    viewerId,
    index,
  }: ListIndexForecastsQuery): Promise<
    Result<ListIndexForecastsOutput, IndexForecastQueryError>
  > {
    return Result.fromPromise(
      async () => {
        const records = await this.prisma.client.indexForecast.findMany({
          where: {
            ...visibleForecastWhere(viewerId),
            ...(index ? { index } : {}),
          },
          select: {
            id: true,
            index: true,
            name: true,
            ownerId: true,
            surveyDate: true,
            surveyEndDate: true,
            revision: true,
            _count: { select: { steps: true } },
            steps: {
              select: { startDate: true, value: true },
              orderBy: { startDate: 'desc' },
              take: 1,
            },
          },
          orderBy: [
            { index: 'asc' },
            { ownerId: { sort: 'asc', nulls: 'first' } },
            { name: 'asc' },
            { id: 'asc' },
          ],
        });
        return records.map(({ steps: [lastStep], ...record }) => ({
          id: record.id,
          index: record.index,
          name: record.name,
          origin: record.ownerId ? 'OWN' : 'SYSTEM',
          revision: record.revision,
          stepCount: record._count.steps,
          survey: toSurveyOutput(record),
          lastStep: lastStep
            ? {
                startDate: CalendarDate.fromUtcDate(
                  lastStep.startDate,
                ).value.toIsoString(),
                value: lastStep.value.toFixed(),
              }
            : null,
        }));
      },
      (cause) => new IndexForecastQueryError(cause),
    );
  }
}
