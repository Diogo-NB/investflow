import {
  AppliedSurvey,
  EEconomicIndex,
  ForecastStep,
  IndexValue,
  IndexForecast,
} from '@investflow/investment-simulator-domain';
import { CalendarDate, UtcInstant } from '@investflow/shared-domain';
import {
  EconomicIndex as PersistedEconomicIndex,
  Prisma,
} from '@prisma/client';
import { IndexValueMapper } from '../../curves/persistence/index-value.mapper';

export const indexForecastInclude = {
  steps: { orderBy: { startDate: 'asc' } },
} satisfies Prisma.IndexForecastInclude;

export type IndexForecastRecord = Prisma.IndexForecastGetPayload<{
  include: typeof indexForecastInclude;
}>;

export class IndexForecastMapper {
  static toDomain(record: IndexForecastRecord): IndexForecast {
    return IndexForecast.reconstitute({
      id: record.id,
      ownerId: record.ownerId,
      index: record.index as EEconomicIndex,
      name: record.name,
      revision: record.revision,
      valuesRevision: record.valuesRevision,
      valuesRevisionPublishedThrough: record.valuesRevisionPublishedThrough
        ? CalendarDate.fromUtcDate(record.valuesRevisionPublishedThrough).value
        : null,
      deletedAt: record.deletedAt
        ? UtcInstant.fromDate(record.deletedAt).value
        : null,
      steps: record.steps.map(IndexForecastMapper.stepToDomain),
      survey: IndexForecastMapper.surveyToDomain(record),
    });
  }

  static surveyToDomain({
    surveyDate,
    surveyEndDate,
  }: Pick<
    IndexForecastRecord,
    'surveyDate' | 'surveyEndDate'
  >): AppliedSurvey | null {
    return surveyDate && surveyEndDate
      ? {
          date: CalendarDate.fromUtcDate(surveyDate).value,
          endDate: CalendarDate.fromUtcDate(surveyEndDate).value,
        }
      : null;
  }

  static stepToDomain({
    startDate,
    value,
  }: Pick<
    IndexForecastRecord['steps'][number],
    'startDate' | 'value'
  >): ForecastStep {
    return ForecastStep.of(
      CalendarDate.fromUtcDate(startDate).value,
      IndexValue.of(value.toString()),
    );
  }

  static toPersistence(
    forecast: IndexForecast,
  ): Omit<Prisma.IndexForecastUncheckedCreateInput, 'steps' | 'simulations'> {
    return {
      id: forecast.id,
      ownerId: forecast.ownerId,
      index: forecast.index as PersistedEconomicIndex,
      name: forecast.name,
      surveyDate: forecast.survey?.date.toUtcDate() ?? null,
      surveyEndDate: forecast.survey?.endDate.toUtcDate() ?? null,
      revision: forecast.revision,
      valuesRevision: forecast.valuesRevision,
      valuesRevisionPublishedThrough:
        forecast.valuesRevisionPublishedThrough?.toUtcDate() ?? null,
      deletedAt: forecast.deletedAt?.date ?? null,
    };
  }

  static stepsToPersistence({
    id,
    steps,
  }: IndexForecast): Prisma.IndexForecastStepCreateManyInput[] {
    return steps.map(({ startDate, value }) => ({
      forecastId: id,
      startDate: startDate.toUtcDate(),
      value: IndexValueMapper.toPersistence(value),
    }));
  }
}
