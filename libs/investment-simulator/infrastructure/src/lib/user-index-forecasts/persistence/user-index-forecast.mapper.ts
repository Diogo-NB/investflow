import {
  EEconomicIndex,
  ForecastStep,
  IndexValue,
  UserIndexForecast,
} from '@investflow/investment-simulator-domain';
import { CalendarDate, UtcInstant } from '@investflow/shared-domain';
import {
  EconomicIndex as PersistedEconomicIndex,
  Prisma,
} from '@prisma/client';
import { IndexValueMapper } from '../../curves/persistence/index-value.mapper';

export const userIndexForecastInclude = {
  steps: { orderBy: { startDate: 'asc' } },
} satisfies Prisma.UserIndexForecastInclude;

export type UserIndexForecastRecord = Prisma.UserIndexForecastGetPayload<{
  include: typeof userIndexForecastInclude;
}>;

export class UserIndexForecastMapper {
  static toDomain(record: UserIndexForecastRecord): UserIndexForecast {
    return UserIndexForecast.reconstitute({
      id: record.id,
      ownerId: record.ownerId,
      index: record.index as EEconomicIndex,
      name: record.name,
      revision: record.revision,
      valuesRevision: record.valuesRevision,
      deletedAt: record.deletedAt
        ? UtcInstant.fromDate(record.deletedAt).value
        : null,
      steps: record.steps.map(UserIndexForecastMapper.stepToDomain),
    });
  }

  static stepToDomain({
    startDate,
    value,
  }: Pick<
    UserIndexForecastRecord['steps'][number],
    'startDate' | 'value'
  >): ForecastStep {
    return ForecastStep.of(
      CalendarDate.fromUtcDate(startDate).value,
      IndexValue.of(value.toString()),
    );
  }

  static toPersistence(
    forecast: UserIndexForecast,
  ): Omit<
    Prisma.UserIndexForecastUncheckedCreateInput,
    'steps' | 'simulations'
  > {
    return {
      id: forecast.id,
      ownerId: forecast.ownerId,
      index: forecast.index as PersistedEconomicIndex,
      name: forecast.name,
      revision: forecast.revision,
      valuesRevision: forecast.valuesRevision,
      deletedAt: forecast.deletedAt?.date ?? null,
    };
  }

  static stepsToPersistence({
    id,
    steps,
  }: UserIndexForecast): Prisma.UserIndexForecastStepCreateManyInput[] {
    return steps.map(({ startDate, value }) => ({
      userForecastId: id,
      startDate: startDate.toUtcDate(),
      value: IndexValueMapper.toPersistence(value),
    }));
  }
}
