import { Clock } from '@investflow/shared-application';
import { EAppErrorCode, Result, UtcInstant } from '@investflow/shared-domain';
import { SimulationRepository } from '../../simulations/simulation.repository';
import {
  indexForecast,
  indexForecastFixture,
  marketForecast,
} from '../shared/index-forecast-fixture';
import { DeleteIndexForecastCommand } from './delete-index-forecast.command';
import { DeleteIndexForecastUseCase } from './delete-index-forecast.use-case';

const NOW = UtcInstant.ofIso('2026-12-24T12:00:00Z');

async function deleteForecast(
  ownerId: string,
  simulationIds: string[],
  forecast = indexForecast('user-1'),
) {
  const { forecastRepository } = indexForecastFixture(vi.fn, forecast);
  const result = await new DeleteIndexForecastUseCase(
    forecastRepository,
    {
      findIdsByForecast: async () => Result.ok(simulationIds),
    } as unknown as SimulationRepository,
    { now: () => NOW } as Clock,
  ).execute(
    DeleteIndexForecastCommand.fromRequest(ownerId, {
      forecastId: forecast.id,
    }),
  );
  return { result, forecast };
}

describe('DeleteIndexForecastUseCase', () => {
  it('deletes a forecast no simulation uses', async () => {
    const { result, forecast } = await deleteForecast('user-1', []);

    expect(result.isOk()).toBe(true);
    expect(forecast.deletedAt).toBe(NOW);
  });

  it('says how many simulations keep it from being deleted', async () => {
    const { result, forecast } = await deleteForecast('user-1', ['a', 'b']);

    expect(result.error.code).toBe(EAppErrorCode.INDEX_FORECAST_IN_USE);
    expect(result.error.metadata).toEqual({ simulationCount: 2 });
    expect(forecast.deletedAt).toBeNull();
  });

  it("reports another user's forecast as missing", async () => {
    const { result } = await deleteForecast('user-2', []);

    expect(result.error.code).toBe(EAppErrorCode.INDEX_FORECAST_NOT_FOUND);
  });

  it("refuses the market's, which nobody can change", async () => {
    const { result, forecast } = await deleteForecast(
      'user-1',
      [],
      marketForecast(),
    );

    expect(result.error.code).toBe(EAppErrorCode.INDEX_FORECAST_READ_ONLY);
    expect(forecast.deletedAt).toBeNull();
  });
});
