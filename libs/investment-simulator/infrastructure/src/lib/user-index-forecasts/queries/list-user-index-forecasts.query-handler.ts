import { Injectable } from '@nestjs/common';
import { QueryHandler } from '@investflow/shared-application';
import { CalendarDate, Result } from '@investflow/shared-domain';
import { PrismaService } from '@investflow/shared-infrastructure';
import { UserIndexForecastQueryError } from './user-index-forecast-query.error';

export interface ListUserIndexForecastsQuery {
  readonly ownerId: string;
  readonly index?: 'CDI' | 'SELIC' | 'IPCA';
}

export interface UserIndexForecastListItem {
  readonly id: string;
  readonly index: 'CDI' | 'SELIC' | 'IPCA';
  readonly name: string;
  readonly revision: number;
  readonly stepCount: number;
  // The value of every later date.
  readonly lastStep: { readonly startDate: string; readonly value: string };
}

export type ListUserIndexForecastsOutput = readonly UserIndexForecastListItem[];

@Injectable()
export class ListUserIndexForecastsQueryHandler
  implements
    QueryHandler<ListUserIndexForecastsQuery, ListUserIndexForecastsOutput>
{
  constructor(private readonly prisma: PrismaService) {}

  execute({
    ownerId,
    index,
  }: ListUserIndexForecastsQuery): Promise<
    Result<ListUserIndexForecastsOutput, UserIndexForecastQueryError>
  > {
    return Result.fromPromise(
      async () => {
        const records = await this.prisma.client.userIndexForecast.findMany({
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
      (cause) => new UserIndexForecastQueryError(cause),
    );
  }
}
