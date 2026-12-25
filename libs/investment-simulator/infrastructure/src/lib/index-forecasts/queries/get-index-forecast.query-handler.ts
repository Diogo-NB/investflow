import { Injectable } from '@nestjs/common';
import {
  ForecastIndexValuesUsedReader,
  IndexForecastNotFoundError,
} from '@investflow/investment-simulator-application';
import {
  CurveInterval,
  IndexValuesUsed,
} from '@investflow/investment-simulator-domain';
import { QueryHandler } from '@investflow/shared-application';
import { AppError, CalendarDate, Result } from '@investflow/shared-domain';
import { PrismaService } from '@investflow/shared-infrastructure';
import {
  type HeldValueOutput,
  toHeldValue,
} from '../../curves/queries/curve-projection';
import {
  type ForecastSurveyOutput,
  type IndexForecastOrigin,
  toSurveyOutput,
  visibleForecastWhere,
} from './index-forecast-projection';
import { IndexForecastQueryError } from './index-forecast-query.error';

export interface GetIndexForecastQuery {
  readonly viewerId: string;
  readonly forecastId: string;
}

export interface IndexValueIntervalItem {
  readonly startDate: string;
  readonly endDate: string;
  readonly value: string;
}

export interface GetIndexForecastOutput {
  readonly id: string;
  readonly index: 'CDI' | 'SELIC' | 'IPCA';
  readonly name: string;
  // SYSTEM for the market's, which nobody can change.
  readonly origin: IndexForecastOrigin;
  readonly revision: number;
  // The market survey it came from; null on a user's, and before the first one.
  readonly survey: ForecastSurveyOutput | null;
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
    // The last one ends with the market's survey, and has no end on a user's
    // forecast.
    readonly expected: readonly {
      readonly startDate: string;
      readonly endDate: string | null;
      readonly value: string;
    }[];
  };
  // The value of every later date, and what it amounts to in a year.
  readonly heldValue: HeldValueOutput;
}

@Injectable()
export class GetIndexForecastQueryHandler
  implements QueryHandler<GetIndexForecastQuery, GetIndexForecastOutput>
{
  constructor(
    private readonly prisma: PrismaService,
    private readonly valuesUsedReader: ForecastIndexValuesUsedReader,
  ) {}

  async execute({
    viewerId,
    forecastId,
  }: GetIndexForecastQuery): Promise<Result<GetIndexForecastOutput, AppError>> {
    const valuesUsed = await this.valuesUsedReader.findVisible(
      viewerId,
      forecastId,
    );
    if (valuesUsed.isErr()) return valuesUsed;
    const forecast = await Result.fromPromise(
      () =>
        this.prisma.client.indexForecast.findFirst({
          where: { id: forecastId, ...visibleForecastWhere(viewerId) },
          select: {
            id: true,
            index: true,
            name: true,
            ownerId: true,
            surveyDate: true,
            surveyEndDate: true,
            revision: true,
            steps: {
              select: { startDate: true, value: true },
              orderBy: { startDate: 'asc' },
            },
          },
        }),
      (cause) => new IndexForecastQueryError(cause),
    );
    if (forecast.isErr()) return forecast;
    const record = forecast.value;
    if (!record) return Result.err(new IndexForecastNotFoundError(forecastId));
    return Result.ok({
      id: record.id,
      index: record.index,
      name: record.name,
      origin: record.ownerId ? 'OWN' : 'SYSTEM',
      revision: record.revision,
      survey: toSurveyOutput(record),
      steps: record.steps.map(({ startDate, value }) => ({
        startDate: CalendarDate.fromUtcDate(startDate).value.toIsoString(),
        value: value.toFixed(),
      })),
      valuesUsed: toValuesUsed(
        valuesUsed.value,
        record.surveyEndDate &&
          CalendarDate.fromUtcDate(record.surveyEndDate).value,
      ),
      heldValue: toHeldValue(
        valuesUsed.value.index,
        valuesUsed.value.lastValue,
      ),
    });
  }
}

function toValuesUsed(
  valuesUsed: IndexValuesUsed,
  surveyEndDate: CalendarDate | null,
): GetIndexForecastOutput['valuesUsed'] {
  const { published, repeated, expected } = valuesUsed;
  const expectedThrough = valuesUsed.expectedThrough(surveyEndDate);
  return {
    publishedThrough: published[published.length - 1].range.end.toIsoString(),
    published: published.map(toIntervalItem),
    repeated: repeated && toIntervalItem(repeated),
    expected: expected.map((interval, i) => ({
      ...toIntervalItem(interval),
      ...(i === expected.length - 1
        ? { endDate: expectedThrough?.toIsoString() ?? null }
        : {}),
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
