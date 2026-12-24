import { Injectable } from '@nestjs/common';
import {
  UserForecastIndexValuePathReader,
  UserIndexForecastNotFoundError,
} from '@investflow/investment-simulator-application';
import {
  CurveInterval,
  IndexValuePath,
} from '@investflow/investment-simulator-domain';
import { QueryHandler } from '@investflow/shared-application';
import { AppError, CalendarDate, Result } from '@investflow/shared-domain';
import { PrismaService } from '@investflow/shared-infrastructure';
import { UserIndexForecastQueryError } from './user-index-forecast-query.error';

export interface GetUserIndexForecastQuery {
  readonly ownerId: string;
  readonly userForecastId: string;
}

export interface IndexValueIntervalItem {
  readonly startDate: string;
  readonly endDate: string;
  readonly value: string;
}

export interface GetUserIndexForecastOutput {
  readonly id: string;
  readonly index: 'CDI' | 'SELIC' | 'IPCA';
  readonly name: string;
  readonly revision: number;
  readonly steps: readonly {
    readonly startDate: string;
    readonly value: string;
  }[];
  // What a calculation on this forecast reads now.
  readonly valuesUsed: {
    readonly publishedThrough: string;
    readonly published: readonly IndexValueIntervalItem[];
    // The last published value, over the dates until the first change expected.
    readonly repeated: IndexValueIntervalItem | null;
    // The last one has no end.
    readonly expected: readonly {
      readonly startDate: string;
      readonly endDate: string | null;
      readonly value: string;
    }[];
  };
}

@Injectable()
export class GetUserIndexForecastQueryHandler
  implements QueryHandler<GetUserIndexForecastQuery, GetUserIndexForecastOutput>
{
  constructor(
    private readonly prisma: PrismaService,
    private readonly valuePaths: UserForecastIndexValuePathReader,
  ) {}

  async execute({
    ownerId,
    userForecastId,
  }: GetUserIndexForecastQuery): Promise<
    Result<GetUserIndexForecastOutput, AppError>
  > {
    const path = await this.valuePaths.findOwned(ownerId, userForecastId);
    if (path.isErr()) return path;
    const forecast = await Result.fromPromise(
      () =>
        this.prisma.client.userIndexForecast.findUnique({
          where: { id: userForecastId, ownerId, deletedAt: null },
          select: {
            id: true,
            index: true,
            name: true,
            revision: true,
            steps: {
              select: { startDate: true, value: true },
              orderBy: { startDate: 'asc' },
            },
          },
        }),
      (cause) => new UserIndexForecastQueryError(cause),
    );
    if (forecast.isErr()) return forecast;
    if (!forecast.value) {
      return Result.err(new UserIndexForecastNotFoundError(userForecastId));
    }
    return Result.ok({
      ...forecast.value,
      steps: forecast.value.steps.map(({ startDate, value }) => ({
        startDate: CalendarDate.fromUtcDate(startDate).value.toIsoString(),
        value: value.toFixed(),
      })),
      valuesUsed: toValuesUsed(path.value),
    });
  }
}

function toValuesUsed({
  published,
  repeated,
  expected,
}: IndexValuePath): GetUserIndexForecastOutput['valuesUsed'] {
  return {
    publishedThrough: published[published.length - 1].range.end.toIsoString(),
    published: published.map(toIntervalItem),
    repeated: repeated && toIntervalItem(repeated),
    expected: expected.map((interval, i) => ({
      ...toIntervalItem(interval),
      ...(i === expected.length - 1 ? { endDate: null } : {}),
    })),
  };
}

function toIntervalItem({
  range,
  value,
}: CurveInterval): IndexValueIntervalItem {
  return {
    startDate: range.start.toIsoString(),
    endDate: range.end.toIsoString(),
    value: value.value.toFixed(),
  };
}
