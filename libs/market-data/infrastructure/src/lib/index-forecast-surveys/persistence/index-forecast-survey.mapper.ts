import {
  ForecastIndex,
  ForecastMedian,
  IndexForecastSurvey,
} from '@investflow/market-data-domain';
import { CalendarDate, CalendarDateRange } from '@investflow/shared-domain';
import { Prisma } from '@prisma/client';
import Decimal from 'decimal.js';

export const indexForecastSurveyInclude = {
  medians: { orderBy: [{ startDate: 'asc' }, { endDate: 'asc' }] },
} satisfies Prisma.IndexForecastSurveyInclude;

export type IndexForecastSurveyRecord = Prisma.IndexForecastSurveyGetPayload<{
  include: typeof indexForecastSurveyInclude;
}>;

export class IndexForecastSurveyMapper {
  static toDomain(record: IndexForecastSurveyRecord): IndexForecastSurvey {
    return IndexForecastSurvey.reconstitute({
      id: record.id,
      index: record.index as ForecastIndex,
      surveyDate: CalendarDate.fromUtcDate(record.surveyDate).value,
      medians: record.medians.map((median) =>
        ForecastMedian.restore(
          CalendarDateRange.of(
            CalendarDate.fromUtcDate(median.startDate).value,
            CalendarDate.fromUtcDate(median.endDate).value,
          ),
          new Decimal(median.value.toString()),
        ),
      ),
    });
  }

  static toPersistence(
    survey: IndexForecastSurvey,
  ): Prisma.IndexForecastSurveyCreateInput {
    return {
      id: survey.id,
      index: survey.index,
      surveyDate: survey.surveyDate.toUtcDate(),
      medians: {
        createMany: {
          data: survey.medians.map(({ period, value }) => ({
            startDate: period.start.toUtcDate(),
            endDate: period.end.toUtcDate(),
            value: value.toFixed(),
          })),
        },
      },
    };
  }
}
