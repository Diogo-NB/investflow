import type {
  CurveDetail,
  CurveSummary,
} from '../../../curves/models/curve.types';
import type { UserIndexForecastDetail } from '../../models/user-index-forecast.types';

export const API = '/api/investment-simulator';
export const FORECASTS = `${API}/user-index-forecasts`;

export const forecast: UserIndexForecastDetail = {
  id: 'forecast',
  index: 'CDI',
  name: 'Queda lenta',
  revision: 3,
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
};

export const marketCurve: CurveDetail = {
  id: 'market',
  index: 'CDI',
  name: 'CDI',
  description: null,
  origin: 'SYSTEM',
  followsMarket: true,
  revision: 1,
  intervals: forecast.valuesUsed.published,
  forecast: {
    surveyDate: '2026-12-18',
    intervals: [
      { startDate: '2026-12-24', endDate: '2027-01-27', value: '0.149' },
      { startDate: '2027-01-28', endDate: '2027-12-31', value: '0.12' },
    ],
  },
  heldValue: { value: '0.12', annualEquivalent: '0.12' },
};

const summary: CurveSummary = {
  id: 'market',
  index: 'CDI',
  name: 'CDI',
  description: null,
  origin: 'SYSTEM',
  followsMarket: true,
  revision: 1,
  coverage: { startDate: '2026-01-02', endDate: '2026-12-23' },
  forecast: null,
};

export const marketRoutes = {
  // An own curve listed first is not the index's page.
  [`GET ${API}/curves?index=CDI`]: [
    { ...summary, id: 'own', origin: 'OWN', followsMarket: false },
    summary,
  ],
  [`GET ${API}/curves/market`]: marketCurve,
};

export const simulationsOnForecast = (total: number) => ({
  [`GET ${API}/simulations?page=1&pageSize=20&userForecastId=forecast`]: {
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
