import {
  Curve,
  CurveInterval,
  EEconomicIndex,
  IndexValue,
} from '@investflow/investment-simulator-domain';
import { CalendarDate, CalendarDateRange } from '@investflow/shared-domain';
import { Prisma } from '@prisma/client';
import { IndexValueMapper } from './index-value.mapper';

export const curveInclude = {
  intervals: { orderBy: { startDate: 'asc' } },
} satisfies Prisma.IndexHistoryInclude;

export type CurveRecord = Prisma.IndexHistoryGetPayload<{
  include: typeof curveInclude;
}>;

export class CurveMapper {
  static toDomain(record: CurveRecord): Curve {
    return Curve.reconstitute({
      id: record.id,
      index: record.index as EEconomicIndex,
      revision: record.revision,
      intervals: record.intervals.map(CurveMapper.intervalToDomain),
    });
  }

  static intervalToDomain(
    record: Pick<
      CurveRecord['intervals'][number],
      'startDate' | 'endDate' | 'value'
    >,
  ): CurveInterval {
    return CurveInterval.create(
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
  }: Curve): Prisma.IndexHistoryIntervalCreateManyInput[] {
    return intervals.map((interval) => ({
      historyId: id,
      startDate: interval.range.start.toUtcDate(),
      endDate: interval.range.end.toUtcDate(),
      value: IndexValueMapper.toPersistence(interval.value),
    }));
  }
}
