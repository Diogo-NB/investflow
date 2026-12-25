// An in-memory repository shared by the use-case specs.
import {
  EEconomicIndex,
  ForecastStep,
  IndexValue,
  IndexForecast,
} from '@investflow/investment-simulator-domain';
import { CalendarDate, Result } from '@investflow/shared-domain';
import { IndexForecastNotFoundError } from '../index-forecast-not-found.error';
import { IndexForecastRepository } from '../index-forecast.repository';

// Specs pass vi.fn, which the library build cannot reference.
type Spy = <F extends (...args: never[]) => unknown>(implementation: F) => F;

export function indexForecast(
  ownerId: string,
  index: EEconomicIndex = EEconomicIndex.CDI,
): IndexForecast {
  return IndexForecast.create({
    ownerId,
    index,
    name: 'Queda lenta',
    steps: [
      ForecastStep.of(CalendarDate.of('2027-07-01'), IndexValue.of('0.09')),
    ],
  }).value.markPersisted();
}

export function indexForecastFixture(
  spy: Spy,
  ...stored: readonly IndexForecast[]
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
        : Result.err(new IndexForecastNotFoundError(id));
    }),
    findOwned: spy(async (id: string, ownerId: string) => {
      const forecast = live(id);
      return forecast?.ownerId === ownerId
        ? Result.ok(forecast)
        : Result.err(new IndexForecastNotFoundError(id));
    }),
    save: spy(async (forecast: IndexForecast) => {
      forecasts.set(forecast.id, forecast);
      forecast.markPersisted();
      return Result.ok(undefined);
    }),
  } satisfies IndexForecastRepository;

  return { forecasts, forecastRepository };
}
