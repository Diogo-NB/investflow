import { act, renderHook, waitFor } from '@testing-library/react';
import { marketForecast } from '../../index-forecasts/feature/test/fixtures';
import { apiFailure, fakeApi, harness } from '../../testing/simulator-harness';
import type { EconomicIndexDetail } from '../models/economic-index.types';
import { useIndexDetails } from './use-index-details';

const API = '/api/investment-simulator';

const published: EconomicIndexDetail = {
  index: 'CDI',
  coverage: { startDate: '2026-01-02', endDate: '2026-12-23' },
  intervals: [
    { startDate: '2026-01-02', endDate: '2026-12-23', value: '0.149' },
  ],
  marketForecast: {
    id: marketForecast.id,
    survey: marketForecast.survey,
  },
};

const routes: Record<string, unknown> = {
  [`GET ${API}/indexes/CDI`]: published,
  [`GET ${API}/index-forecasts/market-forecast`]: marketForecast,
  [`GET ${API}/simulations?page=1&pageSize=20&forecastId=market-forecast`]: {
    items: [],
    total: 7,
    page: 1,
    pageSize: 20,
  },
};

/** Fails the first time it is read, then answers. */
function failingOnce(answer: unknown) {
  let attempts = 0;
  return () => (++attempts === 1 ? apiFailure(500, 'INTERNAL')() : answer);
}

function render(api: ReturnType<typeof fakeApi>) {
  return renderHook(() => useIndexDetails('CDI'), harness(api));
}

describe('useIndexDetails', () => {
  it("reads the published values, the market's forecast, and the simulations on it", async () => {
    const { result } = render(fakeApi(routes));
    expect(result.current.state).toEqual({ status: 'loading' });

    await waitFor(() =>
      expect(result.current.state).toEqual({
        status: 'ready',
        published,
        marketForecast,
      }),
    );
    await waitFor(() =>
      expect(result.current.simulations.state).toMatchObject({ total: 7 }),
    );
  });

  // Half an answer would show the index as if nothing were expected of it.
  it.each([
    `GET ${API}/indexes/CDI`,
    `GET ${API}/index-forecasts/market-forecast`,
  ])('is an error until %s is read again', async (request) => {
    const api = fakeApi({
      ...routes,
      [request]: failingOnce(routes[request]),
    });
    const { result } = render(api);
    await waitFor(() =>
      expect(result.current.state).toEqual({
        status: 'error',
        retrying: false,
      }),
    );

    act(() => result.current.retry());

    await waitFor(() => expect(result.current.state.status).toBe('ready'));
  });
});
