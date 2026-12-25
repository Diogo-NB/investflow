import { act, renderHook, waitFor } from '@testing-library/react';
import {
  apiFailure,
  fakeApi,
  harness,
  withLocation,
} from '../../../testing/simulator-harness';
import { indexForecastValues } from '../../utils/index-forecast-form';
import { useIndexForecastEditor } from '../use-index-forecast-editor';
import {
  FORECASTS,
  forecast,
  forecastRoutes,
  marketForecast,
  marketRoutes,
  simulationsOnForecast,
} from './fixtures';

function render(
  api: ReturnType<typeof fakeApi>,
  id: string | undefined,
  entry: string,
) {
  return renderHook(
    withLocation(() => useIndexForecastEditor(id)),
    harness(api, entry),
  );
}

const NEW = '/previsoes/nova?indice=CDI';
const EDIT = '/previsoes/forecast/editar';

describe('useIndexForecastEditor', () => {
  it("starts a new forecast from the market's changes", async () => {
    const { result } = render(fakeApi(marketRoutes), undefined, NEW);
    expect(result.current.hook.setup.status).toBe('loading');

    await waitFor(() => expect(result.current.hook.setup.status).toBe('ready'));
    const { setup } = result.current.hook;
    expect(setup.status === 'ready' && setup.start).toEqual({
      index: 'CDI',
      forecast: null,
      initialValues: {
        name: '',
        steps: [
          { start: '2027-01-28', value: '14,9' },
          { start: '2027-03-18', value: '12' },
        ],
      },
      surveyDate: '2026-12-18',
      publishedThrough: '2026-12-23',
      lastPublishedValue: '0.149',
    });
  });

  it('starts blank while there is no survey', async () => {
    const { result } = render(
      fakeApi({
        ...marketRoutes,
        [`GET ${FORECASTS}/market-forecast`]: {
          ...marketForecast,
          survey: null,
          steps: [],
          valuesUsed: {
            ...marketForecast.valuesUsed,
            repeated: null,
            expected: [],
          },
        },
      }),
      undefined,
      NEW,
    );
    await waitFor(() => expect(result.current.hook.setup.status).toBe('ready'));
    const { setup } = result.current.hook;
    expect(setup.status === 'ready' && setup.start).toMatchObject({
      initialValues: { name: '', steps: [{ start: '', value: '' }] },
      surveyDate: null,
    });
  });

  it("does not edit the market's forecast", async () => {
    const { result } = render(
      fakeApi({
        ...marketRoutes,
        ...simulationsOnForecast(0),
        [`GET ${FORECASTS}/forecast`]: { ...forecast, origin: 'SYSTEM' },
      }),
      'forecast',
      EDIT,
    );
    await waitFor(() =>
      expect(result.current.hook.setup.status).toBe('read-only'),
    );
  });

  it('asks for the index of a new forecast', () => {
    const { result } = render(fakeApi({}), undefined, '/previsoes/nova');
    expect(result.current.hook.setup.status).toBe('index-missing');
  });

  it('creates once and opens the forecast', async () => {
    const api = fakeApi({
      ...marketRoutes,
      [`POST ${FORECASTS}`]: { forecastId: 'created' },
    });
    const { result } = render(api, undefined, NEW);
    await waitFor(() => expect(result.current.hook.setup.status).toBe('ready'));
    const values = {
      name: 'Queda',
      steps: [{ start: '2027-07-01', value: '11,5' }],
    };

    act(() => {
      result.current.hook.save.create('CDI', values);
      result.current.hook.save.create('CDI', values);
    });

    await waitFor(() =>
      expect(result.current.location.pathname).toBe('/previsoes/created'),
    );
    expect(api.bodies(`POST ${FORECASTS}`)).toEqual([
      {
        index: 'CDI',
        name: 'Queda',
        steps: [{ startDate: '2027-07-01', value: '0.115' }],
      },
    ]);
  });

  it('edits only what changed, with the revision read', async () => {
    const api = fakeApi({
      ...forecastRoutes,
      [`PATCH ${FORECASTS}/forecast`]: undefined,
    });
    const { result } = render(api, 'forecast', EDIT);
    await waitFor(() => expect(result.current.hook.setup.status).toBe('ready'));
    await waitFor(() =>
      expect(result.current.hook.simulations).toMatchObject({ total: 2 }),
    );

    act(() =>
      result.current.hook.save.edit(forecast, {
        ...indexForecastValues(forecast),
        name: 'Outra',
      }),
    );

    await waitFor(() =>
      expect(result.current.location.pathname).toBe('/previsoes/forecast'),
    );
    expect(api.bodies(`PATCH ${FORECASTS}/forecast`)).toEqual([
      { revision: 3, name: 'Outra' },
    ]);
  });

  it('reports a revision conflict and reloads the saved version', async () => {
    const api = fakeApi({
      ...forecastRoutes,
      [`PATCH ${FORECASTS}/forecast`]: apiFailure(
        409,
        'INDEX_FORECAST_REVISION_CONFLICT',
      ),
    });
    const { result } = render(api, 'forecast', EDIT);
    await waitFor(() => expect(result.current.hook.setup.status).toBe('ready'));

    act(() =>
      result.current.hook.save.edit(forecast, {
        ...indexForecastValues(forecast),
        name: 'Outra',
      }),
    );
    await waitFor(() =>
      expect(result.current.hook.save.problem?.conflict).toBe(true),
    );

    await act(() => result.current.hook.save.reload());
    expect(result.current.hook.save.problem).toBeNull();
    const { setup } = result.current.hook;
    expect(setup.status === 'ready' && setup.loadGeneration).toBe(1);
  });

  it('tells a missing forecast from a failed read', async () => {
    const failing = (status: number) =>
      render(
        fakeApi({
          ...forecastRoutes,
          [`GET ${FORECASTS}/forecast`]: apiFailure(status, 'X'),
        }),
        'forecast',
        EDIT,
      ).result;
    const missing = failing(404);
    const failed = failing(500);
    await waitFor(() =>
      expect(missing.current.hook.setup.status).toBe('missing'),
    );
    await waitFor(() => expect(failed.current.hook.setup.status).toBe('error'));
  });
});
