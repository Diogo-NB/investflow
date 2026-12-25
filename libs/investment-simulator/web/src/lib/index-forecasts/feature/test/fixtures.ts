import type { CurveSummary } from '../../../curves/models/curve.types';
import type { IndexForecastDetail } from '../../models/index-forecast.types';

export const API = '/api/investment-simulator';
export const FORECASTS = `${API}/index-forecasts`;

export const forecast: IndexForecastDetail = {
  id: 'forecast',
  index: 'CDI',
  name: 'Queda lenta',
  origin: 'OWN',
  revision: 3,
  survey: null,
  steps: [{ startDate: '2027-07-01', value: '0.115' }],
  valuesUsed: {
    publishedThrough: '2026-12-23',
    published: [
      { startDate: '2026-01-02', endDate: '2026-12-23', value: '0.149' },
    ],
    repeated: {
      startDate: '2026-12-24',
      endDate: '2027-06-30',
      value: '0.149',
    },
    expected: [{ startDate: '2027-07-01', endDate: null, value: '0.115' }],
  },
  heldValue: { value: '0.115', annualEquivalent: '0.115' },
};

export const marketForecast: IndexForecastDetail = {
  ...forecast,
  id: 'market-forecast',
  name: 'Do mercado',
  origin: 'SYSTEM',
  revision: 1,
  survey: { date: '2026-12-18', endDate: '2027-12-31' },
  steps: [
    { startDate: '2027-01-28', value: '0.149' },
    { startDate: '2027-03-18', value: '0.12' },
  ],
  valuesUsed: {
    ...forecast.valuesUsed,
    repeated: {
      startDate: '2026-12-24',
      endDate: '2027-01-27',
      value: '0.149',
    },
    expected: [
      { startDate: '2027-01-28', endDate: '2027-03-17', value: '0.149' },
      { startDate: '2027-03-18', endDate: '2027-12-31', value: '0.12' },
    ],
  },
  heldValue: { value: '0.12', annualEquivalent: '0.12' },
};

const publishedCurve: CurveSummary = {
  id: 'market',
  index: 'CDI',
  name: 'CDI',
  description: null,
  origin: 'SYSTEM',
  marketForecast: { id: 'market-forecast', survey: marketForecast.survey },
  revision: 1,
  coverage: { startDate: '2026-01-02', endDate: '2026-12-23' },
};

export const marketRoutes = {
  // An own curve listed first is not the index's page.
  [`GET ${API}/curves?index=CDI`]: [
    { ...publishedCurve, id: 'own', origin: 'OWN', marketForecast: null },
    publishedCurve,
  ],
  [`GET ${FORECASTS}?index=CDI`]: [marketForecast, forecast].map(
    ({ steps, valuesUsed: _, heldValue: __, ...summary }) => ({
      ...summary,
      stepCount: steps.length,
      lastStep: steps.at(-1) ?? null,
    }),
  ),
  [`GET ${FORECASTS}/market-forecast`]: marketForecast,
};

export const simulationsOnForecast = (total: number) => ({
  [`GET ${API}/simulations?page=1&pageSize=20&forecastId=forecast`]: {
    items: [],
    total,
    page: 1,
    pageSize: 20,
  },
});

export const forecastRoutes = {
  ...marketRoutes,
  ...simulationsOnForecast(2),
  [`GET ${FORECASTS}/forecast`]: forecast,
};
