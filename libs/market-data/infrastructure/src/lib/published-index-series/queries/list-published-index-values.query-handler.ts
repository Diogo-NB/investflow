import { Injectable } from '@nestjs/common';
import { QueryHandler } from '@investflow/shared-application';
import {
  AppError,
  CalendarDate,
  CalendarDateRange,
  Result,
} from '@investflow/shared-domain';
import { PrismaService } from '@investflow/shared-infrastructure';
import type { PaginatedResult } from '@investflow/shared-types';
import { Prisma } from '@prisma/client';
import {
  PublishedIndexCode,
  PublishedIndexValueUnit,
  UNITS_BY_PUBLISHED_INDEX,
} from './published-index-projection';
import { PublishedIndexValuesQueryError } from './published-index-values-query.error';

export interface ListPublishedIndexValuesQuery {
  readonly index: PublishedIndexCode;
  readonly startDate: string;
  readonly endDate: string;
  readonly page: number;
  readonly pageSize: number;
}

export interface PublishedIndexValueItem {
  readonly referenceDate: string;
  readonly value: string;
}

// Oldest first. The first item may be dated before startDate: a day without a
// published value, such as a weekend, keeps the last one before it, and a month
// is dated its first day. A month not published yet has no item, since the
// month before it measured only itself.
export interface ListPublishedIndexValuesOutput
  extends PaginatedResult<PublishedIndexValueItem> {
  readonly index: PublishedIndexCode;
  readonly unit: PublishedIndexValueUnit;
  // Null while nothing is stored. No earlier date has a value.
  readonly firstReferenceDate: string | null;
}

@Injectable()
export class ListPublishedIndexValuesQueryHandler
  implements
    QueryHandler<ListPublishedIndexValuesQuery, ListPublishedIndexValuesOutput>
{
  constructor(private readonly prisma: PrismaService) {}

  async execute(
    query: ListPublishedIndexValuesQuery,
  ): Promise<Result<ListPublishedIndexValuesOutput, AppError>> {
    const range = CalendarDateRange.create(
      CalendarDate.of(query.startDate),
      CalendarDate.of(query.endDate),
    );
    if (range.isErr()) return range;

    return Result.fromPromise(
      () => this.list(query, range.value),
      (cause) => new PublishedIndexValuesQueryError(cause),
    );
  }

  private async list(
    { index, page, pageSize }: ListPublishedIndexValuesQuery,
    range: CalendarDateRange,
  ): Promise<ListPublishedIndexValuesOutput> {
    const values = this.prisma.client.publishedIndexValue;
    const ofIndex: Prisma.PublishedIndexValueWhereInput = { series: { index } };
    const start = range.start.toUtcDate();
    const isMonthly = UNITS_BY_PUBLISHED_INDEX[index] === 'FRACTION_PER_MONTH';
    const startOfMonth = range.start.addDays(1 - range.start.day).toUtcDate();
    const [first, inEffectAtStart] = await Promise.all([
      values.findFirst({
        where: ofIndex,
        orderBy: { referenceDate: 'asc' },
        select: { referenceDate: true },
      }),
      values.findFirst({
        where: {
          ...ofIndex,
          referenceDate: {
            lte: start,
            ...(isMonthly && { gte: startOfMonth }),
          },
        },
        orderBy: { referenceDate: 'desc' },
        select: { referenceDate: true },
      }),
    ]);

    const where: Prisma.PublishedIndexValueWhereInput = {
      ...ofIndex,
      referenceDate: {
        gte: inEffectAtStart?.referenceDate ?? start,
        lte: range.end.toUtcDate(),
      },
    };
    const [records, total] = await Promise.all([
      values.findMany({
        where,
        orderBy: { referenceDate: 'asc' },
        select: { referenceDate: true, value: true },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      values.count({ where }),
    ]);
    return {
      index,
      unit: UNITS_BY_PUBLISHED_INDEX[index],
      firstReferenceDate: first
        ? CalendarDate.fromUtcDate(first.referenceDate).value.toIsoString()
        : null,
      items: records.map(({ referenceDate, value }) => ({
        referenceDate:
          CalendarDate.fromUtcDate(referenceDate).value.toIsoString(),
        value: value.toFixed(),
      })),
      total,
      page,
      pageSize,
    };
  }
}
