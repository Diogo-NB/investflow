import {
  EEconomicIndex,
  ForecastStep,
  IndexForecast,
  IndexValue,
} from '@investflow/investment-simulator-domain';
import {
  AppError,
  CalendarDate,
  EAppErrorCode,
  Result,
} from '@investflow/shared-domain';
import { curveFixture } from '../../curves/shared/curve-fixture';
import { indexForecastFixture } from '../shared/index-forecast-fixture';
import { CheckForecastAgainstPublicationCommand } from './check-forecast-against-publication.command';
import { CheckForecastAgainstPublicationUseCase } from './check-forecast-against-publication.use-case';

// Expects the CDI to have moved on 15 October 2026, which did not happen.
const contradicted = () =>
  IndexForecast.create({
    ownerId: 'user-1',
    index: EEconomicIndex.CDI,
    name: 'Queda lenta',
    steps: [
      ForecastStep.of(CalendarDate.of('2026-10-15'), IndexValue.of('0.11')),
    ],
    publishedThrough: CalendarDate.of('2026-10-14'),
  }).value.markPersisted();

function setup(...stored: readonly IndexForecast[]) {
  const { forecastRepository } = indexForecastFixture(vi.fn, ...stored);
  const { curveRepository, clock, given } = curveFixture(vi.fn);
  // The CDI published at 12% through 31 October 2026.
  given(null);
  const useCase = new CheckForecastAgainstPublicationUseCase(
    forecastRepository,
    curveRepository,
    clock,
  );
  return {
    forecastRepository,
    curveRepository,
    execute: (forecastId: string) =>
      useCase.execute(CheckForecastAgainstPublicationCommand.of(forecastId)),
  };
}

describe('CheckForecastAgainstPublicationUseCase', () => {
  it('saves the forecast that the published values contradict', async () => {
    const forecast = contradicted();
    const { forecastRepository, execute } = setup(forecast);

    expect((await execute(forecast.id)).isOk()).toBe(true);

    expect(forecast.valuesRevision).toBe(2);
    expect(forecast.valuesRevisionPublishedThrough?.toIsoString()).toBe(
      '2026-10-31',
    );
    expect(forecastRepository.save).toHaveBeenCalledWith(forecast);
  });

  it('acknowledges the check of a forecast that no longer exists', async () => {
    const { forecastRepository, execute } = setup();

    expect((await execute('deleted')).isOk()).toBe(true);
    expect(forecastRepository.save).not.toHaveBeenCalled();
  });

  it('returns any other failed read so the queue retries', async () => {
    const failure = new AppError('Falhou.', {
      code: EAppErrorCode.REPOSITORY_FIND_FAILED,
      kind: 'infrastructure',
    });
    const forecast = contradicted();
    const { forecastRepository, curveRepository, execute } = setup(forecast);
    vi.spyOn(curveRepository, 'findSystemCurve').mockResolvedValueOnce(
      Result.err(failure) as never,
    );
    expect((await execute(forecast.id)).error).toBe(failure);

    vi.spyOn(forecastRepository, 'findById').mockResolvedValueOnce(
      Result.err(failure) as never,
    );
    expect((await execute(forecast.id)).error).toBe(failure);
    expect(forecastRepository.save).not.toHaveBeenCalled();
  });
});
