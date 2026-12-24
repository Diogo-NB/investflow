import { Clock } from '@investflow/shared-application';
import { EAppErrorCode, Result, UtcInstant } from '@investflow/shared-domain';
import { SimulationRepository } from '../../simulations/simulation.repository';
import {
  userForecast,
  userIndexForecastFixture,
} from '../shared/user-index-forecast-fixture';
import { DeleteUserIndexForecastCommand } from './delete-user-index-forecast.command';
import { DeleteUserIndexForecastUseCase } from './delete-user-index-forecast.use-case';

const NOW = UtcInstant.ofIso('2026-12-24T12:00:00Z');

async function deleteForecast(ownerId: string, simulationIds: string[]) {
  const forecast = userForecast('user-1');
  const { forecastRepository } = userIndexForecastFixture(vi.fn, forecast);
  const result = await new DeleteUserIndexForecastUseCase(
    forecastRepository,
    {
      findIdsByUserForecast: async () => Result.ok(simulationIds),
    } as unknown as SimulationRepository,
    { now: () => NOW } as Clock,
  ).execute(
    DeleteUserIndexForecastCommand.fromRequest(ownerId, {
      userForecastId: forecast.id,
    }),
  );
  return { result, forecast };
}

describe('DeleteUserIndexForecastUseCase', () => {
  it('deletes a forecast no simulation uses', async () => {
    const { result, forecast } = await deleteForecast('user-1', []);

    expect(result.isOk()).toBe(true);
    expect(forecast.deletedAt).toBe(NOW);
  });

  it('says how many simulations keep it from being deleted', async () => {
    const { result, forecast } = await deleteForecast('user-1', ['a', 'b']);

    expect(result.error.code).toBe(EAppErrorCode.USER_INDEX_FORECAST_IN_USE);
    expect(result.error.metadata).toEqual({ simulationCount: 2 });
    expect(forecast.deletedAt).toBeNull();
  });

  it("reports another user's forecast as missing", async () => {
    const { result } = await deleteForecast('user-2', []);

    expect(result.error.code).toBe(EAppErrorCode.USER_INDEX_FORECAST_NOT_FOUND);
  });
});
