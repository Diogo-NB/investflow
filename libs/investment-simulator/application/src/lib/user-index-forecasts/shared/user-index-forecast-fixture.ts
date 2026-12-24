// An in-memory repository shared by the use-case specs.
import {
  EEconomicIndex,
  ForecastStep,
  IndexValue,
  UserIndexForecast,
} from '@investflow/investment-simulator-domain';
import { CalendarDate, Result } from '@investflow/shared-domain';
import { UserIndexForecastNotFoundError } from '../user-index-forecast-not-found.error';
import { UserIndexForecastRepository } from '../user-index-forecast.repository';

// Specs pass vi.fn, which the library build cannot reference.
type Spy = <F extends (...args: never[]) => unknown>(implementation: F) => F;

export function userForecast(
  ownerId: string,
  index: EEconomicIndex = EEconomicIndex.CDI,
): UserIndexForecast {
  return UserIndexForecast.create({
    ownerId,
    index,
    name: 'Queda lenta',
    steps: [
      ForecastStep.of(CalendarDate.of('2027-07-01'), IndexValue.of('0.09')),
    ],
  }).value.markPersisted();
}

export function userIndexForecastFixture(
  spy: Spy,
  ...stored: readonly UserIndexForecast[]
) {
  const forecasts = new Map(stored.map((forecast) => [forecast.id, forecast]));
  const live = (id: string) => {
    const forecast = forecasts.get(id);
    return forecast?.deletedAt ? undefined : forecast;
  };

  const forecastRepository = {
    findById: spy(async (id: string) => {
      const forecast = live(id);
      return forecast
        ? Result.ok(forecast)
        : Result.err(new UserIndexForecastNotFoundError(id));
    }),
    findOwned: spy(async (id: string, ownerId: string) => {
      const forecast = live(id);
      return forecast?.ownerId === ownerId
        ? Result.ok(forecast)
        : Result.err(new UserIndexForecastNotFoundError(id));
    }),
    save: spy(async (forecast: UserIndexForecast) => {
      forecasts.set(forecast.id, forecast);
      forecast.markPersisted();
      return Result.ok(undefined);
    }),
  } satisfies UserIndexForecastRepository;

  return { forecasts, forecastRepository };
}
