import {
  IndexHistory,
  IndexValueInterval,
  EEconomicIndex,
  IndexValue,
} from '@investflow/investment-simulator-domain';
import { CalendarDate, CalendarDateRange } from '@investflow/shared-domain';
import { Prisma } from '@prisma/client';
import { IndexValueMapper } from './index-value.mapper';

export const indexHistoryInclude = {
  intervals: { orderBy: { startDate: 'asc' } },
} satisfies Prisma.IndexHistoryInclude;

export type IndexHistoryRecord = Prisma.IndexHistoryGetPayload<{
  include: typeof indexHistoryInclude;
}>;

export class IndexHistoryMapper {
  static toDomain(record: IndexHistoryRecord): IndexHistory {
    return IndexHistory.reconstitute({
      id: record.id,
      index: record.index as EEconomicIndex,
      revision: record.revision,
      intervals: record.intervals.map(IndexHistoryMapper.intervalToDomain),
    });
  }

  static intervalToDomain(
    record: Pick<
      IndexHistoryRecord['intervals'][number],
      'startDate' | 'endDate' | 'value'
    >,
  ): IndexValueInterval {
    return IndexValueInterval.create(
      CalendarDateRange.of(
        CalendarDate.fromUtcDate(record.startDate).value,
        CalendarDate.fromUtcDate(record.endDate).value,
      ),
      IndexValue.of(record.value.toString()),
    );
  }

  static intervalsToPersistence({
    id,
    intervals,
  }: IndexHistory): Prisma.IndexHistoryIntervalCreateManyInput[] {
    return intervals.map((interval) => ({
      historyId: id,
      startDate: interval.range.start.toUtcDate(),
      endDate: interval.range.end.toUtcDate(),
      value: IndexValueMapper.toPersistence(interval.value),
    }));
  }
}
