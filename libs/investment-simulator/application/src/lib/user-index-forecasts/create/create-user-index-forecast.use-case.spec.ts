import { EEconomicIndex } from '@investflow/investment-simulator-domain';
import { EAppErrorCode } from '@investflow/shared-domain';
import { userIndexForecastFixture } from '../shared/user-index-forecast-fixture';
import { CreateUserIndexForecastCommand } from './create-user-index-forecast.command';
import { CreateUserIndexForecastUseCase } from './create-user-index-forecast.use-case';

const command = (value = '0.09') =>
  CreateUserIndexForecastCommand.fromRequest('user-1', {
    index: EEconomicIndex.CDI,
    name: 'Queda lenta',
    steps: [{ startDate: '2027-07-01', value }],
  });

describe('CreateUserIndexForecastUseCase', () => {
  it("saves the user's forecast", async () => {
    const { forecasts, forecastRepository } = userIndexForecastFixture(vi.fn);

    const created = await new CreateUserIndexForecastUseCase(
      forecastRepository,
    ).execute(command());

    const forecast = forecasts.get(created.value.userForecastId);
    expect(forecast?.ownerId).toBe('user-1');
    expect(forecast?.steps[0].startDate.toIsoString()).toBe('2027-07-01');
  });

  it('saves nothing when the forecast is invalid', async () => {
    const { forecastRepository } = userIndexForecastFixture(vi.fn);

    const created = await new CreateUserIndexForecastUseCase(
      forecastRepository,
    ).execute(command('-0.1'));

    expect(created.error.code).toBe(EAppErrorCode.INVALID_USER_INDEX_FORECAST);
    expect(forecastRepository.save).not.toHaveBeenCalled();
  });
});
