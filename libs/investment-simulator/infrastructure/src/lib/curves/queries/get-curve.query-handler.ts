import { Injectable } from '@nestjs/common';
import { CurveNotFoundError } from '@investflow/investment-simulator-application';
import {
  EEconomicIndex,
  IndexValue,
} from '@investflow/investment-simulator-domain';
import { QueryHandler } from '@investflow/shared-application';
import { CalendarDate, Result } from '@investflow/shared-domain';
import { PrismaService } from '@investflow/shared-infrastructure';
import { Prisma } from '@prisma/client';
import {
  findMarketForecasts,
  type MarketForecastSummary,
} from '../../index-forecasts/queries/index-forecast-projection';
import { CurveQueryError } from './curve-query.error';
import {
  CurveOrigin,
  HeldValueOutput,
  isPublishedCurve,
  toHeldValue,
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
  // What the market expects after its values. Null unless it is the curve with
  // the published values of its index, which every forecast continues.
  readonly marketForecast: MarketForecastSummary | null;
  readonly revision: number;
  // Published by the Banco Central or entered by the owner.
  readonly intervals: readonly CurveIntervalItem[];
  // The value of every later date, and what it amounts to in a year. Null when a
  // forecast says it instead.
  readonly heldValue: HeldValueOutput | null;
}

const curveSelect = {
  id: true,
  index: true,
  name: true,
  description: true,
  ownerId: true,
  revision: true,
  intervals: {
    select: { startDate: true, endDate: true, value: true },
    orderBy: { startDate: 'asc' },
  },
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
        if (!record) return null;
        const marketForecasts = await findMarketForecasts(this.prisma);
        return this.toOutput(
          record,
          isPublishedCurve(record)
            ? (marketForecasts.get(record.index) ?? null)
            : null,
        );
      },
      (cause) => new CurveQueryError(cause),
    );
    if (result.isErr()) return result;
    return result.value
      ? Result.ok(result.value)
      : Result.err(new CurveNotFoundError(query.curveId));
  }

  private toOutput(
    record: CurveRecord,
    marketForecast: MarketForecastSummary | null,
  ): GetCurveOutput {
    const { value: lastValue } = record.intervals[record.intervals.length - 1];
    return {
      id: record.id,
      index: record.index,
      name: record.name,
      description: record.description,
      origin: record.ownerId ? 'OWN' : 'SYSTEM',
      marketForecast,
      revision: record.revision,
      intervals: record.intervals.map(toIntervalItem),
      heldValue: marketForecast
        ? null
        : toHeldValue(
            EEconomicIndex[record.index],
            IndexValue.of(lastValue.toString()),
          ),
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
