import type { IndexForecast } from '@investflow/investment-simulator-domain';
import { Clock } from '@investflow/shared-application';
import { EAppErrorCode, Result, UtcInstant } from '@investflow/shared-domain';
import { SimulationRepository } from '../../simulations/simulation.repository';
import {
  indexForecast,
  indexForecastFixture,
} from '../shared/index-forecast-fixture';
import { DeleteIndexForecastCommand } from './delete-index-forecast.command';
import { DeleteIndexForecastUseCase } from './delete-index-forecast.use-case';

const NOW = UtcInstant.ofIso('2026-12-24T12:00:00Z');

async function deleteForecast({
  ownerId,
  simulationIds,
  forecast = indexForecast('user-1'),
}: {
  readonly ownerId: string;
  readonly simulationIds: string[];
  readonly forecast?: IndexForecast;
}) {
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
  return { result, forecast, forecastRepository };
}

describe('DeleteIndexForecastUseCase', () => {
  it('deletes a forecast no simulation uses', async () => {
    const { result, forecast, forecastRepository } = await deleteForecast({
      ownerId: 'user-1',
      simulationIds: [],
    });

    expect(result.isOk()).toBe(true);
    expect(forecast.deletedAt).toBe(NOW);
    expect(forecastRepository.save).toHaveBeenCalledWith(forecast);
  });

  it('saves nothing while simulations use the forecast', async () => {
    const { result, forecastRepository } = await deleteForecast({
      ownerId: 'user-1',
      simulationIds: ['a', 'b'],
    });

    expect(result.error.metadata).toEqual({ simulationCount: 2 });
    expect(forecastRepository.save).not.toHaveBeenCalled();
  });

  it("reports another user's forecast as missing", async () => {
    const { result } = await deleteForecast({
      ownerId: 'user-2',
      simulationIds: [],
    });

    expect(result.error.code).toBe(EAppErrorCode.INDEX_FORECAST_NOT_FOUND);
  });
});
