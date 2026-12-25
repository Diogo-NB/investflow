import { Injectable } from '@nestjs/common';
import { QueryHandler } from '@investflow/shared-application';
import { CalendarDate, Result } from '@investflow/shared-domain';
import { PrismaService } from '@investflow/shared-infrastructure';
import { IndexForecastQueryError } from './index-forecast-query.error';

export interface ListIndexForecastsQuery {
  readonly ownerId: string;
  readonly index?: 'CDI' | 'SELIC' | 'IPCA';
}

export interface IndexForecastListItem {
  readonly id: string;
  readonly index: 'CDI' | 'SELIC' | 'IPCA';
  readonly name: string;
  readonly revision: number;
  readonly stepCount: number;
  // The value of every later date.
  readonly lastStep: { readonly startDate: string; readonly value: string };
}

export type ListIndexForecastsOutput = readonly IndexForecastListItem[];

@Injectable()
export class ListIndexForecastsQueryHandler
  implements QueryHandler<ListIndexForecastsQuery, ListIndexForecastsOutput>
{
  constructor(private readonly prisma: PrismaService) {}

  execute({
    ownerId,
    index,
  }: ListIndexForecastsQuery): Promise<
    Result<ListIndexForecastsOutput, IndexForecastQueryError>
  > {
    return Result.fromPromise(
      async () => {
        const records = await this.prisma.client.indexForecast.findMany({
          where: { ownerId, deletedAt: null, ...(index ? { index } : {}) },
          select: {
            id: true,
            index: true,
            name: true,
            revision: true,
            _count: { select: { steps: true } },
            steps: {
              select: { startDate: true, value: true },
              orderBy: { startDate: 'desc' },
              take: 1,
            },
          },
          orderBy: [{ index: 'asc' }, { name: 'asc' }, { id: 'asc' }],
        });
        return records.map(({ _count, steps: [lastStep], ...forecast }) => ({
          ...forecast,
          stepCount: _count.steps,
          lastStep: {
            startDate: CalendarDate.fromUtcDate(
              lastStep.startDate,
            ).value.toIsoString(),
            value: lastStep.value.toFixed(),
          },
        }));
      },
      (cause) => new IndexForecastQueryError(cause),
    );
  }
}
