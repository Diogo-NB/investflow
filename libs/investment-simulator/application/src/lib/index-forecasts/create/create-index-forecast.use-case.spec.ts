import { EEconomicIndex } from '@investflow/investment-simulator-domain';
import { EAppErrorCode } from '@investflow/shared-domain';
import { curveFixture } from '../../curves/shared/curve-fixture';
import { indexForecastFixture } from '../shared/index-forecast-fixture';
import { CreateIndexForecastCommand } from './create-index-forecast.command';
import { CreateIndexForecastUseCase } from './create-index-forecast.use-case';

const command = (value = '0.09') =>
  CreateIndexForecastCommand.fromRequest('user-1', {
    index: EEconomicIndex.CDI,
    name: 'Queda lenta',
    steps: [{ startDate: '2027-07-01', value }],
  });

function setup() {
  const { forecasts, forecastRepository } = indexForecastFixture(vi.fn);
  const { curveRepository, given } = curveFixture(vi.fn);
  // The CDI published through 31 October 2026.
  given(null);
  return {
    forecasts,
    forecastRepository,
    useCase: new CreateIndexForecastUseCase(
      forecastRepository,
      curveRepository,
    ),
  };
}

describe('CreateIndexForecastUseCase', () => {
  it("saves the user's forecast", async () => {
    const { forecasts, useCase } = setup();

    const created = await useCase.execute(command());

    const forecast = forecasts.get(created.value.forecastId);
    expect(forecast?.ownerId).toBe('user-1');
    expect(forecast?.steps[0].startDate.toIsoString()).toBe('2027-07-01');
    expect(forecast?.valuesRevisionPublishedThrough?.toIsoString()).toBe(
      '2026-10-31',
    );
  });

  it('saves nothing when the forecast is invalid', async () => {
    const { forecastRepository, useCase } = setup();

    const created = await useCase.execute(command('-0.1'));

    expect(created.error.code).toBe(EAppErrorCode.INVALID_INDEX_FORECAST);
    expect(forecastRepository.save).not.toHaveBeenCalled();
  });
});
