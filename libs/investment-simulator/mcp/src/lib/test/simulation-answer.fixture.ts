export const SIMULATION_ID = '0191d3a0-0000-7000-8000-000000000001';
export const OFFER_ID = '0191d3a0-0000-7000-8000-000000000002';
export const PLAN_ID = '0191d3a0-0000-7000-8000-000000000003';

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
    priceIndexUpdate: null,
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
