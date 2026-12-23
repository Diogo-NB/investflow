import { Injectable } from '@nestjs/common';
import { CalendarDate, Result } from '@investflow/shared-domain';
import { PrismaService } from '@investflow/shared-infrastructure';
import {
  PUBLISHED_INDEXES,
  PublishedIndexCode,
  publishedIndexValueChange,
  PublishedIndexValueChange,
  PublishedIndexValueUnit,
  UNITS_BY_PUBLISHED_INDEX,
} from './published-index-projection';
import { PublishedIndexValuesQueryError } from './published-index-values-query.error';

export interface LatestPublishedIndexValue {
  readonly index: PublishedIndexCode;
  readonly referenceDate: string;
  readonly value: string;
  readonly unit: PublishedIndexValueUnit;
  // Null while the index has a single value.
  readonly changeFromPrevious:
    | (PublishedIndexValueChange & { readonly previousReferenceDate: string })
    | null;
}

// An index with nothing stored yet is absent.
export interface GetLatestPublishedIndexValuesOutput {
  readonly items: readonly LatestPublishedIndexValue[];
}

@Injectable()
export class GetLatestPublishedIndexValuesQueryHandler {
  constructor(private readonly prisma: PrismaService) {}

  execute(): Promise<
    Result<GetLatestPublishedIndexValuesOutput, PublishedIndexValuesQueryError>
  > {
    return Result.fromPromise(
      async () => {
        const items = await Promise.all(
          PUBLISHED_INDEXES.map((index) => this.findLatest(index)),
        );
        return { items: items.filter((item) => item !== null) };
      },
      (cause) => new PublishedIndexValuesQueryError(cause),
    );
  }

  // Two steps, so the cost does not grow with the years stored. The newest
  // series alone is not enough: in January the previous value is in the last
  // year's.
  private async findLatest(
    index: PublishedIndexCode,
  ): Promise<LatestPublishedIndexValue | null> {
    const newestSeries = await this.prisma.client.publishedIndexSeries.findMany(
      {
        where: { index },
        orderBy: { year: 'desc' },
        take: 2,
        select: { id: true },
      },
    );
    const [latest, previous] =
      await this.prisma.client.publishedIndexValue.findMany({
        where: { seriesId: { in: newestSeries.map(({ id }) => id) } },
        orderBy: { referenceDate: 'desc' },
        take: 2,
        select: { referenceDate: true, value: true },
      });
    if (!latest) return null;

    return {
      index,
      referenceDate: CalendarDate.fromUtcDate(
        latest.referenceDate,
      ).value.toIsoString(),
      value: latest.value.toFixed(),
      unit: UNITS_BY_PUBLISHED_INDEX[index],
      changeFromPrevious: previous
        ? {
            ...publishedIndexValueChange(index, previous.value, latest.value),
            previousReferenceDate: CalendarDate.fromUtcDate(
              previous.referenceDate,
            ).value.toIsoString(),
          }
        : null,
    };
  }
}
