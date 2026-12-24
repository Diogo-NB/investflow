import { act, renderHook, waitFor } from '@testing-library/react';
import {
  apiFailure,
  fakeApi,
  harness,
  withLocation,
} from '../../../testing/simulator-harness';
import { useUserIndexForecastDetails } from '../use-user-index-forecast-details';
import {
  FORECASTS,
  forecast,
  forecastRoutes,
  simulationsOnForecast,
} from './fixtures';

function render(api: ReturnType<typeof fakeApi>) {
  return renderHook(
    withLocation(() => useUserIndexForecastDetails('forecast')),
    harness(api, '/previsoes/forecast'),
  );
}

describe('useUserIndexForecastDetails', () => {
  it('reads the forecast and the simulations on it', async () => {
    const { result } = render(fakeApi(forecastRoutes));

    await waitFor(() =>
      expect(result.current.hook.state).toEqual({ status: 'ready', forecast }),
    );
    await waitFor(() =>
      expect(result.current.hook.simulations.state).toMatchObject({ total: 2 }),
    );
  });

  it("deletes the forecast and returns to its index's page", async () => {
    const api = fakeApi({
      ...forecastRoutes,
      ...simulationsOnForecast(0),
      [`DELETE ${FORECASTS}/forecast`]: undefined,
    });
    const { result } = render(api);
    await waitFor(() => expect(result.current.hook.state.status).toBe('ready'));
    await waitFor(() =>
      expect(api.calls().some((call) => call.includes('/curves?'))).toBe(true),
    );

    act(() => {
      result.current.hook.remove.run();
    });

    await waitFor(() =>
      expect(result.current.location.pathname).toMatch(/^\/curvas/),
    );
    expect(
      api.calls().filter((call) => call.startsWith('DELETE')),
    ).toHaveLength(1);
  });

  it('stays and says why when a simulation started using it', async () => {
    const api = fakeApi({
      ...forecastRoutes,
      [`DELETE ${FORECASTS}/forecast`]: apiFailure(
        409,
        'USER_INDEX_FORECAST_IN_USE',
        { simulationCount: 1 },
        '1 simulação usa esta previsão.',
      ),
    });
    const { result } = render(api);
    await waitFor(() => expect(result.current.hook.state.status).toBe('ready'));

    act(() => result.current.hook.remove.run());

    await waitFor(() =>
      expect(result.current.hook.remove.problem).toBe(
        '1 simulação usa esta previsão.',
      ),
    );
    expect(result.current.location.pathname).toBe('/previsoes/forecast');
  });

  it('has its own state for a missing forecast', async () => {
    const { result } = render(
      fakeApi({
        ...forecastRoutes,
        [`GET ${FORECASTS}/forecast`]: apiFailure(404, 'X'),
      }),
    );
    await waitFor(() =>
      expect(result.current.hook.state.status).toBe('missing'),
    );
  });
});
