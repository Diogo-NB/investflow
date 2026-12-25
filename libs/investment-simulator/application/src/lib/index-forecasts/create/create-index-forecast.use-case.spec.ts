import { EEconomicIndex } from '@investflow/investment-simulator-domain';
import { EAppErrorCode } from '@investflow/shared-domain';
import { indexForecastFixture } from '../shared/index-forecast-fixture';
import { CreateIndexForecastCommand } from './create-index-forecast.command';
import { CreateIndexForecastUseCase } from './create-index-forecast.use-case';

const command = (value = '0.09') =>
  CreateIndexForecastCommand.fromRequest('user-1', {
    index: EEconomicIndex.CDI,
    name: 'Queda lenta',
    steps: [{ startDate: '2027-07-01', value }],
  });

describe('CreateIndexForecastUseCase', () => {
  it("saves the user's forecast", async () => {
    const { forecasts, forecastRepository } = indexForecastFixture(vi.fn);

    const created = await new CreateIndexForecastUseCase(
      forecastRepository,
    ).execute(command());

    const forecast = forecasts.get(created.value.forecastId);
    expect(forecast?.ownerId).toBe('user-1');
    expect(forecast?.steps[0].startDate.toIsoString()).toBe('2027-07-01');
  });

  it('saves nothing when the forecast is invalid', async () => {
    const { forecastRepository } = indexForecastFixture(vi.fn);

    const created = await new CreateIndexForecastUseCase(
      forecastRepository,
    ).execute(command('-0.1'));

    expect(created.error.code).toBe(EAppErrorCode.INVALID_INDEX_FORECAST);
    expect(forecastRepository.save).not.toHaveBeenCalled();
  });
});
