import { Injectable } from '@nestjs/common';
import { CurveNotFoundError } from '@investflow/investment-simulator-application';
import {
  EEconomicIndex,
  INDEX_VALUE_CONVENTIONS,
  IndexValue,
} from '@investflow/investment-simulator-domain';
import { QueryHandler } from '@investflow/shared-application';
import { CalendarDate, Result } from '@investflow/shared-domain';
import { PrismaService } from '@investflow/shared-infrastructure';
import { Prisma } from '@prisma/client';
import { CurveQueryError } from './curve-query.error';
import {
  CurveOrigin,
  followsMarket,
  visibleCurveWhere,
} from './curve-projection';

export interface GetCurveQuery {
  readonly viewerId: string;
  readonly curveId: string;
}

export interface CurveIntervalItem {
  readonly startDate: string;
  readonly endDate: string;
  readonly value: string;
}

export interface GetCurveOutput {
  readonly id: string;
  readonly index: 'CDI' | 'SELIC' | 'IPCA';
  readonly name: string;
  readonly description: string | null;
  readonly origin: CurveOrigin;
  // Whether it is the one a user's forecasts of its index continue.
  readonly followsMarket: boolean;
  readonly revision: number;
  // Published by the Banco Central or entered by the owner.
  readonly intervals: readonly CurveIntervalItem[];
  // What the market expects after them, for the curves that have it.
  readonly forecast: {
    readonly surveyDate: string;
    readonly intervals: readonly CurveIntervalItem[];
  } | null;
  // The value of every later date, and what it amounts to in a year.
  readonly heldValue: {
    readonly value: string;
    readonly annualEquivalent: string;
  };
}

const intervalsSelect = {
  select: { startDate: true, endDate: true, value: true },
  orderBy: { startDate: 'asc' },
} satisfies Prisma.Curve$intervalsArgs;

const curveSelect = {
  id: true,
  index: true,
  name: true,
  description: true,
  ownerId: true,
  revision: true,
  intervals: intervalsSelect,
  forecastSurveyDate: true,
  forecastIntervals: intervalsSelect,
} satisfies Prisma.CurveSelect;

type CurveRecord = Prisma.CurveGetPayload<{ select: typeof curveSelect }>;

@Injectable()
export class GetCurveQueryHandler
  implements QueryHandler<GetCurveQuery, GetCurveOutput>
{
  constructor(private readonly prisma: PrismaService) {}

  async execute(
    query: GetCurveQuery,
  ): Promise<Result<GetCurveOutput, CurveQueryError | CurveNotFoundError>> {
    const result = await Result.fromPromise(
      async () => {
        const record = await this.prisma.client.curve.findFirst({
          where: { id: query.curveId, ...visibleCurveWhere(query.viewerId) },
          select: curveSelect,
        });
        return record ? this.toOutput(record) : null;
      },
      (cause) => new CurveQueryError(cause),
    );
    if (result.isErr()) return result;
    return result.value
      ? Result.ok(result.value)
      : Result.err(new CurveNotFoundError(query.curveId));
  }

  private toOutput(record: CurveRecord): GetCurveOutput {
    const { value: heldValue } = [
      ...record.intervals,
      ...record.forecastIntervals,
    ].slice(-1)[0];
    return {
      id: record.id,
      index: record.index,
      name: record.name,
      description: record.description,
      origin: record.ownerId ? 'OWN' : 'SYSTEM',
      followsMarket: followsMarket(record),
      revision: record.revision,
      intervals: record.intervals.map(toIntervalItem),
      forecast: record.forecastSurveyDate
        ? {
            surveyDate: CalendarDate.fromUtcDate(
              record.forecastSurveyDate,
            ).value.toIsoString(),
            intervals: record.forecastIntervals.map(toIntervalItem),
          }
        : null,
      heldValue: {
        value: heldValue.toFixed(),
        annualEquivalent: INDEX_VALUE_CONVENTIONS[EEconomicIndex[record.index]]
          .annualEquivalentOf(IndexValue.of(heldValue.toString()))
          .toFixed(),
      },
    };
  }
}

function toIntervalItem(
  interval: CurveRecord['intervals'][number],
): CurveIntervalItem {
  return {
    startDate: CalendarDate.fromUtcDate(interval.startDate).value.toIsoString(),
    endDate: CalendarDate.fromUtcDate(interval.endDate).value.toIsoString(),
    value: interval.value.toFixed(),
  };
}
