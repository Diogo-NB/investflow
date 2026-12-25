import type { IndexForecast } from '@investflow/investment-simulator-domain';
import { Clock } from '@investflow/shared-application';
import { EAppErrorCode, UtcInstant } from '@investflow/shared-domain';
import { curveFixture } from '../../curves/shared/curve-fixture';
import { EditIndexForecastCommandInput } from '../shared/index-forecast-command-input.type';
import {
  indexForecast,
  indexForecastFixture,
  marketForecast,
} from '../shared/index-forecast-fixture';
import { EditIndexForecastCommand } from './edit-index-forecast.command';
import { EditIndexForecastUseCase } from './edit-index-forecast.use-case';

const NOW = UtcInstant.ofIso('2026-12-24T12:00:00Z');

async function edit({
  actorId,
  request,
  forecast = indexForecast('user-1'),
}: {
  readonly actorId: string;
  readonly request: EditIndexForecastCommandInput;
  readonly forecast?: IndexForecast;
}) {
  const { forecastRepository } = indexForecastFixture(vi.fn, forecast);
  const { curveRepository, given } = curveFixture(vi.fn);
  // The CDI published through 31 October 2026.
  given(null);
  const result = await new EditIndexForecastUseCase(
    forecastRepository,
    curveRepository,
    { now: () => NOW } as Clock,
  ).execute(
    EditIndexForecastCommand.fromRequest(
      actorId,
      { forecastId: forecast.id },
      request,
    ),
  );
  return { result, forecast, forecastRepository };
}

describe('EditIndexForecastUseCase', () => {
  it('replaces the steps, keeping the name left out', async () => {
    const { result, forecast } = await edit({
      actorId: 'user-1',
      request: {
        revision: 1,
        steps: [{ startDate: '2028-01-03', value: '0.08' }],
      },
    });

    expect(result.isOk()).toBe(true);
    expect(forecast.name).toBe('Queda lenta');
    expect(forecast.steps[0].startDate.toIsoString()).toBe('2028-01-03');
    expect(forecast.valuesRevisionPublishedThrough?.toIsoString()).toBe(
      '2026-10-31',
    );
  });

  it.each([
    [
      "another user's forecast",
      'user-2',
      1,
      EAppErrorCode.INDEX_FORECAST_NOT_FOUND,
    ],
    [
      'a revision that moved on',
      'user-1',
      2,
      EAppErrorCode.INDEX_FORECAST_REVISION_CONFLICT,
    ],
  ])('refuses %s', async (_case, actorId, revision, code) => {
    const { result, forecastRepository } = await edit({
      actorId,
      request: {
        revision,
        name: 'Outra',
      },
    });

    expect(result.error.code).toBe(code);
    expect(forecastRepository.save).not.toHaveBeenCalled();
  });

  it('saves nothing when the forecast refuses the edit', async () => {
    const { result, forecastRepository } = await edit({
      actorId: 'user-1',
      request: { revision: 1, name: 'Outra' },
      forecast: marketForecast(),
    });

    expect(result.error.code).toBe(EAppErrorCode.INDEX_FORECAST_READ_ONLY);
    expect(forecastRepository.save).not.toHaveBeenCalled();
  });
});
