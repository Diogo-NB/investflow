import type { OfferSummary } from '../offers/models/offer.types';
import type {
  SimulationResult,
  TaxRules,
  CurveOption,
  RemunerationOption,
  SimulationOptions,
  SimulationWorkspace,
  TitleTypeOption,
  ForecastOption,
} from '../simulations/models/simulation.types';

export const cdiCurve: CurveOption = {
  id: 'cdi',
  name: 'CDI Local',
  description: null,
  origin: 'SYSTEM',
  marketForecast: { id: 'cdi-market', survey: null },
  coverage: { startDate: '2026-01-01', endDate: '2028-12-31' },
};

export const selicCurve: CurveOption = {
  ...cdiCurve,
  id: 'selic',
  name: 'SELIC Local',
  marketForecast: { id: 'selic-market', survey: null },
};

export const cdiMarketForecast: ForecastOption = {
  id: 'cdi-market',
  name: 'Do mercado',
  origin: 'SYSTEM',
};

const selicMarketForecast: ForecastOption = {
  ...cdiMarketForecast,
  id: 'selic-market',
};

export const cdiForecast: ForecastOption = {
  id: 'cdi-forecast',
  name: 'Queda lenta',
  origin: 'OWN',
};

export const remunerations: RemunerationOption[] = [
  { kind: 'PREFIXED', index: null, curves: [], forecasts: [] },
  {
    kind: 'CDI_PERCENTAGE',
    index: 'CDI',
    curves: [cdiCurve],
    forecasts: [cdiMarketForecast, cdiForecast],
  },
  {
    kind: 'SELIC_PERCENTAGE',
    index: 'SELIC',
    curves: [selicCurve],
    forecasts: [selicMarketForecast],
  },
  {
    kind: 'IPCA_PLUS',
    index: 'IPCA',
    curves: [],
    forecasts: [],
  },
];

export const selicOffer: OfferSummary = {
  id: 'offer',
  titleType: 'CDB',
  name: null,
  origin: 'SYSTEM',
  revision: 1,
  issuerName: 'Outro',
  maturityDate: '2028-12-29',
  redemptionTerms: { kind: 'AT_MATURITY' },
  remunerationTerms: { kind: 'SELIC_PERCENTAGE', rate: '1' },
};

export const cdiOffer: OfferSummary = {
  id: 'cdi-offer',
  titleType: 'CDB',
  name: 'Reserva',
  origin: 'OWN',
  revision: 2,
  issuerName: 'Banco Local',
  maturityDate: '2026-03-02',
  redemptionTerms: { kind: 'DAILY' },
  remunerationTerms: { kind: 'CDI_PERCENTAGE', rate: '1.05' },
};

const IOF_PERCENTAGES = [
  96, 93, 90, 86, 83, 80, 76, 73, 70, 66, 63, 60, 56, 53, 50, 46, 43, 40, 36,
  33, 30, 26, 23, 20, 16, 13, 10, 6, 3,
];

export const taxRules: TaxRules = {
  iof: {
    exemptFromCalendarDays: 30,
    dailyRates: IOF_PERCENTAGES.map((percentage, index) => ({
      calendarDay: index + 1,
      rate: (percentage / 100).toString(),
    })),
  },
  incomeTax: {
    brackets: [
      { fromCalendarDays: 1, upToCalendarDays: 180, rate: '0.225' },
      { fromCalendarDays: 181, upToCalendarDays: 360, rate: '0.2' },
      { fromCalendarDays: 361, upToCalendarDays: 720, rate: '0.175' },
      { fromCalendarDays: 721, upToCalendarDays: null, rate: '0.15' },
    ],
  },
};

const BANK_TITLE = {
  remunerations: remunerations.map(({ kind }) => ({
    kind,
    maturityDay: null,
    custodyFee: null,
  })),
  redemptionKinds: ['AT_MATURITY', 'DAILY'],
  canMatureOnNonBusinessDay: false,
  fixedIssuerName: null,
} as const satisfies Partial<TitleTypeOption>;

const custodyFee = (exemptBalance: string) => ({
  annualRate: '0.002',
  exemptBalance,
});

export const options: SimulationOptions = {
  titleTypes: [
    {
      ...BANK_TITLE,
      titleType: 'CDB',
      incomeTax: { kind: 'REGRESSIVE' },
      minimumTermMonths: null,
      minimumTermMonthsWithPriceIndex: 12,
    },
    {
      ...BANK_TITLE,
      titleType: 'LCI',
      incomeTax: {
        kind: 'FLAT_FROM_INVESTMENT_DATE',
        rate: '0.05',
        taxedFromInvestmentDate: '2027-01-01',
      },
      minimumTermMonths: 6,
      minimumTermMonthsWithPriceIndex: 36,
    },
    {
      ...BANK_TITLE,
      titleType: 'LCA',
      incomeTax: {
        kind: 'FLAT_FROM_INVESTMENT_DATE',
        rate: '0.05',
        taxedFromInvestmentDate: '2027-01-01',
      },
      minimumTermMonths: 6,
      minimumTermMonthsWithPriceIndex: 12,
    },
    {
      titleType: 'TREASURY_BOND',
      incomeTax: { kind: 'REGRESSIVE' },
      minimumTermMonths: null,
      minimumTermMonthsWithPriceIndex: null,
      remunerations: [
        { kind: 'PREFIXED', maturityDay: 1, custodyFee: custodyFee('0') },
        { kind: 'SELIC_PLUS', maturityDay: 1, custodyFee: custodyFee('10000') },
        { kind: 'IPCA_PLUS', maturityDay: 15, custodyFee: custodyFee('0') },
      ],
      redemptionKinds: ['DAILY'],
      canMatureOnNonBusinessDay: true,
      fixedIssuerName: 'Tesouro Nacional',
    },
  ],
  remunerations,
  offers: [selicOffer, cdiOffer],
  taxRules,
};

export function simulationResult(
  overrides: Partial<SimulationResult> = {},
): SimulationResult {
  return {
    calculatedAt: '2026-10-10T12:00:00.000Z',
    principal: '10000',
    term: {
      investmentDate: '2026-01-02',
      maturityDate: '2026-03-02',
      paymentDate: '2026-03-02',
      businessDays: 40,
      calendarDays: 59,
    },
    gross: {
      finalBalance: '10217.38395154335823',
      earnings: '217.38395154335823',
      rateOfReturn: {
        forPeriod: '0.021738395154335823',
        annual: '0.144468126410318',
        monthly: '0.011305617245902',
      },
    },
    net: {
      finalBalance: '10168.472562446102112',
      earnings: '168.472562446102112',
      rateOfReturn: {
        forPeriod: '0.0168472562446102112',
        annual: '0.111281466381612',
        monthly: '0.008830254377311',
      },
    },
    taxes: {
      iof: {
        base: '217.38395154335823',
        rate: null,
        amount: '0',
        formula: 'Isento: prazo de 30 dias ou mais',
      },
      incomeTax: {
        base: '217.38395154335823',
        rate: '0.225',
        amount: '48.911389097256118',
        formula: 'R$ 217,38 × 22,5% = R$ 48,91',
      },
      total: '48.911389097256118',
    },
    custodyFee: '0',
    ...overrides,
  };
}

export const treasuryOffer: OfferSummary = {
  id: 'treasury-offer',
  titleType: 'TREASURY_BOND',
  name: null,
  origin: 'OWN',
  revision: 1,
  issuerName: 'Tesouro Nacional',
  maturityDate: '2032-08-15',
  redemptionTerms: { kind: 'DAILY' },
  remunerationTerms: { kind: 'IPCA_PLUS', rate: '0.0743' },
};

export const workspace: SimulationWorkspace = {
  simulation: {
    id: 'sim',
    revision: 3,
    investment: {
      principal: '10000',
      investmentDate: '2026-01-02',
      curveId: null,
      forecastId: 'cdi-market',
    },
  },
  offer: {
    id: cdiOffer.id,
    titleType: cdiOffer.titleType,
    name: cdiOffer.name,
    origin: cdiOffer.origin,
    revision: cdiOffer.revision,
    issuerName: cdiOffer.issuerName,
    maturityDate: cdiOffer.maturityDate,
    redemptionTerms: cdiOffer.redemptionTerms,
    remunerationTerms: cdiOffer.remunerationTerms,
    deleted: false,
    scope: 'CATALOG',
    basedOn: null,
  },
  curve: null,
  forecast: {
    ...cdiMarketForecast,
    deleted: false,
    surveyDate: null,
    usedFrom: null,
    heldFrom: null,
  },
  priceIndexUpdate: null,
  custodyFeeRule: null,
  calculation: {
    status: 'CALCULATED',
    changedAt: '2026-10-10T12:00:00.000Z',
    cause: { kind: 'SIMULATION_EDITED' },
    reason: null,
  },
  isSettled: true,
  remainingTerm: null,
  result: simulationResult(),
};

// The same simulation with its own terms (110% instead of 105%), based on
// cdiOffer.
export const ownTermsWorkspace: SimulationWorkspace = {
  ...workspace,
  offer: {
    ...workspace.offer,
    id: 'own-terms',
    revision: 1,
    remunerationTerms: { kind: 'CDI_PERCENTAGE', rate: '1.1' },
    scope: 'SIMULATION',
    basedOn: { ...workspace.offer, deleted: false },
  },
};

export const optionsRoute = {
  'GET /api/investment-simulator/simulation-options': options,
};
