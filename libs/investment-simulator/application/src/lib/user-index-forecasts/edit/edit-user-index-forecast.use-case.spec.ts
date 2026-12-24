import { Clock } from '@investflow/shared-application';
import { EAppErrorCode, UtcInstant } from '@investflow/shared-domain';
import { EditUserIndexForecastCommandInput } from '../shared/user-index-forecast-command-input.type';
import {
  userForecast,
  userIndexForecastFixture,
} from '../shared/user-index-forecast-fixture';
import { EditUserIndexForecastCommand } from './edit-user-index-forecast.command';
import { EditUserIndexForecastUseCase } from './edit-user-index-forecast.use-case';

const NOW = UtcInstant.ofIso('2026-12-24T12:00:00Z');

async function edit(
  actorId: string,
  request: EditUserIndexForecastCommandInput,
) {
  const forecast = userForecast('user-1');
  const { forecastRepository } = userIndexForecastFixture(vi.fn, forecast);
  const result = await new EditUserIndexForecastUseCase(forecastRepository, {
    now: () => NOW,
  } as Clock).execute(
    EditUserIndexForecastCommand.fromRequest(
      actorId,
      { userForecastId: forecast.id },
      request,
    ),
  );
  return { result, forecast, forecastRepository };
}

describe('EditUserIndexForecastUseCase', () => {
  it('replaces the steps, keeping the name left out', async () => {
    const { result, forecast } = await edit('user-1', {
      revision: 1,
      steps: [{ startDate: '2028-01-03', value: '0.08' }],
    });

    expect(result.isOk()).toBe(true);
    expect(forecast.name).toBe('Queda lenta');
    expect(forecast.steps[0].startDate.toIsoString()).toBe('2028-01-03');
  });

  it.each([
    [
      "another user's forecast",
      'user-2',
      1,
      EAppErrorCode.USER_INDEX_FORECAST_NOT_FOUND,
    ],
    [
      'a revision that moved on',
      'user-1',
      2,
      EAppErrorCode.USER_INDEX_FORECAST_REVISION_CONFLICT,
    ],
  ])('refuses %s', async (_case, actorId, revision, code) => {
    const { result, forecastRepository } = await edit(actorId, {
      revision,
      name: 'Outra',
    });

    expect(result.error.code).toBe(code);
    expect(forecastRepository.save).not.toHaveBeenCalled();
  });
});
