import {
  Curve,
  CurveForecast,
  CurveInterval,
  EEconomicIndex,
  IndexValue,
} from '@investflow/investment-simulator-domain';
import {
  CalendarDate,
  CalendarDateRange,
  UtcInstant,
} from '@investflow/shared-domain';
import {
  EconomicIndex as PersistedEconomicIndex,
  Prisma,
} from '@prisma/client';
import { IndexValueMapper } from './index-value.mapper';

export const curveInclude = {
  intervals: { orderBy: { startDate: 'asc' } },
  forecastIntervals: { orderBy: { startDate: 'asc' } },
} satisfies Prisma.CurveInclude;

export type CurveRecord = Prisma.CurveGetPayload<{
  include: typeof curveInclude;
}>;

export class CurveMapper {
  static toDomain(record: CurveRecord): Curve {
    return Curve.reconstitute({
      id: record.id,
      index: record.index as EEconomicIndex,
      ownerId: record.ownerId,
      name: record.name,
      description: record.description,
      revision: record.revision,
      valuesRevision: record.valuesRevision,
      deletedAt: record.deletedAt
        ? UtcInstant.fromDate(record.deletedAt).value
        : null,
      intervals: record.intervals.map(CurveMapper.intervalToDomain),
      forecast: record.forecastSurveyDate
        ? CurveForecast.of(
            CalendarDate.fromUtcDate(record.forecastSurveyDate).value,
            record.forecastIntervals.map(CurveMapper.intervalToDomain),
          )
        : null,
    });
  }

  static toPersistence(
    curve: Curve,
  ): Omit<
    Prisma.CurveUncheckedCreateInput,
    'intervals' | 'forecastIntervals' | 'simulations'
  > {
    return {
      id: curve.id,
      ownerId: curve.ownerId,
      index: curve.index as PersistedEconomicIndex,
      name: curve.name,
      description: curve.description,
      revision: curve.revision,
      valuesRevision: curve.valuesRevision,
      forecastSurveyDate: curve.forecast?.surveyDate.toUtcDate() ?? null,
      deletedAt: curve.deletedAt?.date ?? null,
    };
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

  // A curve's own intervals or its forecast's, whose rows have the same shape.
  static intervalsToPersistence(
    curveId: string,
    intervals: readonly CurveInterval[],
  ): Prisma.CurveIntervalCreateManyInput[] {
    return intervals.map((interval) => ({
      curveId,
      startDate: interval.range.start.toUtcDate(),
      endDate: interval.range.end.toUtcDate(),
      value: IndexValueMapper.toPersistence(interval.value),
    }));
  }
}
