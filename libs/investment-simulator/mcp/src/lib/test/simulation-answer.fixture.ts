export const SIMULATION_ID = '0191d3a0-0000-7000-8000-000000000001';
export const OFFER_ID = '0191d3a0-0000-7000-8000-000000000002';
export const PLAN_ID = '0191d3a0-0000-7000-8000-000000000003';

// What the API answers for the forecast of a simulation.
export function forecastAnswer({
  origin = 'SYSTEM' as 'SYSTEM' | 'OWN',
  name = 'Previsão do mercado',
  usedFrom = null as string | null,
  heldFrom = null as string | null,
} = {}) {
  return {
    id: PLAN_ID,
    name,
    origin,
    deleted: false,
    surveyDate: origin === 'SYSTEM' ? '2026-12-18' : null,
    usedFrom,
    heldFrom,
  };
}

// What the API answers for one simulation.
export function simulationAnswer({
  status = 'CALCULATED',
  isSettled = true,
} = {}) {
  return {
    simulation: {
      id: SIMULATION_ID,
      revision: 1,
      investment: {
        principal: '10000',
        investmentDate: '2026-12-21',
        curveId: null,
        forecastId: null,
      },
    },
    offer: {
      id: OFFER_ID,
      titleType: 'CDB',
      name: null,
      issuerName: null,
      maturityDate: '2028-12-21',
      redemptionTerms: { kind: 'AT_MATURITY' },
      remunerationTerms: { kind: 'PREFIXED', rate: '0.12' },
      origin: 'OWN',
      revision: 1,
      deleted: false,
      scope: 'CATALOG',
      basedOn: null,
    },
    curve: null,
    forecast: null as ReturnType<typeof forecastAnswer> | null,
    priceIndexUpdate: null,
    custodyFeeRule: null as {
      annualRate: string;
      exemptBalance: string;
    } | null,
    calculation: {
      status,
      changedAt: '2026-12-21T12:00:00.000Z',
      cause: { kind: 'CREATED' },
      reason: null,
    },
    isSettled,
    remainingTerm: null,
    result: null,
  };
}

export function resultAnswer({
  maturityDate,
  paymentDate,
  custodyFee,
}: {
  readonly maturityDate: string;
  readonly paymentDate: string;
  readonly custodyFee: string;
}) {
  const outcome = {
    finalBalance: '11323.53',
    earnings: '1323.53',
    rateOfReturn: { forPeriod: '0.13', annual: '0.11', monthly: '0.009' },
  };
  const tax = { base: '1323.53', rate: '0.175', amount: '231.62', formula: '' };
  return {
    calculatedAt: '2026-12-21T12:00:00.000Z',
    principal: '10000',
    term: {
      investmentDate: '2024-01-02',
      maturityDate,
      paymentDate,
      businessDays: 292,
      calendarDays: 428,
    },
    gross: outcome,
    net: outcome,
    taxes: { iof: tax, incomeTax: tax, total: '231.62' },
    custodyFee,
  };
}
