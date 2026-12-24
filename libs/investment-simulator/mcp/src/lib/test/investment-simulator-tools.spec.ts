import { ToolTestBench } from '@investflow/shared-mcp/testing';
import { InvestmentSimulatorMcpModule } from '../investment-simulator-mcp.module';
import {
  OFFER_ID,
  PLAN_ID,
  resultAnswer,
  SIMULATION_ID,
  simulationAnswer,
} from './simulation-answer.fixture';

const BASE = '/investment-simulator';
const WORKSPACE = `GET ${BASE}/simulation-workspaces/${SIMULATION_ID}`;
const investment = {
  principal: '10000.00',
  investmentDate: '2026-12-21',
  curveId: null,
};

describe('InvestmentSimulatorMcpModule', () => {
  let tools: ToolTestBench;

  afterEach(async () => {
    vi.restoreAllMocks();
    await tools.close();
  });

  const bench = async (
    routes: Parameters<typeof ToolTestBench.create>[1] = {},
  ) =>
    (tools = await ToolTestBench.create(InvestmentSimulatorMcpModule, routes));

  it('creates a simulation once and answers its result', async () => {
    await bench({
      [`POST ${BASE}/simulations`]: { body: { simulationId: SIMULATION_ID } },
      [WORKSPACE]: { body: simulationAnswer() },
    });

    const { answer } = await tools.call('create_simulation', {
      terms: { kind: 'OFFER', offerId: OFFER_ID },
      investment,
    });

    expect(answer).toMatchObject({
      state: 'DONE',
      reference: { simulationId: SIMULATION_ID },
      outcome: { warning: null, isSettled: true },
    });
    expect(tools.requests).toEqual([
      {
        route: `POST ${BASE}/simulations`,
        body: { offerId: OFFER_ID, investment },
      },
      { route: WORKSPACE, body: null },
    ]);
  });

  it.each(['INVALID', 'FAILED'])(
    'answers a calculation that is %s at once, with a warning',
    async (status) => {
      await bench({
        [WORKSPACE]: { body: simulationAnswer({ status, isSettled: false }) },
      });

      const { answer } = await tools.call('get_simulation', {
        simulationId: SIMULATION_ID,
      });

      expect(answer).toMatchObject({
        state: 'DONE',
        outcome: { warning: expect.any(String) },
      });
      expect(tools.requests).toHaveLength(1);
    },
  );

  it('waits for the result of premises that changed after it', async () => {
    await bench({
      [WORKSPACE]: [
        { body: simulationAnswer({ isSettled: false }) },
        { body: simulationAnswer() },
      ],
    });

    const { answer } = await tools.call('get_simulation', {
      simulationId: SIMULATION_ID,
    });

    expect(answer).toMatchObject({ state: 'DONE' });
    expect(tools.requests).toHaveLength(2);
  });

  it('says what a result with the IPCA rests on', async () => {
    const simulation = {
      ...simulationAnswer(),
      curve: {
        id: OFFER_ID,
        name: 'IPCA',
        deleted: false,
        lastIntervalEnd: '2026-11-30',
        assumedValues: {
          forecast: {
            surveyDate: '2026-12-18',
            startDate: '2026-12-01',
            endDate: '2030-12-31',
          },
          heldFrom: '2031-01-01',
        },
      },
      priceIndexUpdate: { index: 'IPCA', dayOfMonth: 15, indexLagMonths: 1 },
    };
    await bench({ [WORKSPACE]: { body: simulation } });

    const { answer } = await tools.call('get_simulation', {
      simulationId: SIMULATION_ID,
    });

    expect(answer).toMatchObject({
      outcome: {
        warning: null,
        notes: [
          expect.stringContaining('day 15 by the IPCA'),
          expect.stringContaining('market forecast surveyed on 2026-12-18'),
          expect.stringContaining('From 2031-01-01'),
        ],
      },
    });
  });

  it('says when a bond is paid and how it is corrected', async () => {
    const answered = simulationAnswer();
    const simulation = {
      ...answered,
      offer: {
        ...answered.offer,
        titleType: 'TREASURY_BOND',
        issuerName: 'Tesouro Nacional',
        maturityDate: '2025-03-01',
        redemptionTerms: { kind: 'DAILY' },
        remunerationTerms: { kind: 'IPCA_PLUS', rate: '0.06' },
      },
      priceIndexUpdate: { index: 'IPCA', dayOfMonth: 15, indexLagMonths: 1 },
      result: resultAnswer({
        maturityDate: '2025-03-01',
        paymentDate: '2025-03-05',
        custodyFee: '1.4871',
      }),
    };
    await bench({ [WORKSPACE]: { body: simulation } });

    const { answer } = await tools.call('get_simulation', {
      simulationId: SIMULATION_ID,
    });

    expect(answer).toMatchObject({
      outcome: {
        result: { custodyFee: '1.49', term: { paymentDate: '2025-03-05' } },
        notes: [
          expect.stringContaining('paid on 2025-03-05'),
          expect.stringMatching(/1 month\(s\) before\.$/),
        ],
      },
    });
  });

  it.each([
    ['0', '43.08', /of the balance\.$/],
    // Exempt here, though not together with another one.
    ['10000', '0', /above R\$ 10000\..*as if it were the only one/],
  ])(
    'says what the custody fee of any title assumes, with R$ %s exempt',
    async (exemptBalance, custodyFee, note) => {
      await bench({
        [WORKSPACE]: {
          body: {
            ...simulationAnswer(),
            custodyFeeRule: { annualRate: '0.002', exemptBalance },
            result: resultAnswer({
              maturityDate: '2025-03-05',
              paymentDate: '2025-03-05',
              custodyFee,
            }),
          },
        },
      });

      const { answer } = await tools.call('get_simulation', {
        simulationId: SIMULATION_ID,
      });

      expect(answer).toMatchObject({
        outcome: { notes: [expect.stringMatching(note)] },
      });
    },
  );

  describe('a result from before a change of index', () => {
    const cdiCurve = {
      id: OFFER_ID,
      name: 'CDI',
      deleted: false,
      lastIntervalEnd: '2026-10-30',
      assumedValues: { forecast: null, heldFrom: '2026-10-31' },
    };
    const ipcaCurve = {
      ...cdiCurve,
      name: 'IPCA',
      assumedValues: {
        forecast: {
          surveyDate: '2026-12-18',
          startDate: '2026-12-01',
          endDate: '2030-12-31',
        },
        heldFrom: null,
      },
    };
    const priceIndexUpdate = {
      index: 'IPCA',
      dayOfMonth: 15,
      indexLagMonths: 1,
    };

    it.each([
      ['CDI to IPCA', 'INVALID', { curve: cdiCurve, priceIndexUpdate }],
      ['IPCA to CDI', 'INVALID', { curve: ipcaCurve }],
      [
        'a failed calculation',
        'FAILED',
        {
          curve: ipcaCurve,
          priceIndexUpdate,
          custodyFeeRule: { annualRate: '0.002', exemptBalance: '0' },
        },
      ],
    ])('is only said to be outdated: %s', async (_, status, terms) => {
      await bench({
        [WORKSPACE]: {
          body: { ...simulationAnswer({ status, isSettled: false }), ...terms },
        },
      });

      const { answer } = await tools.call('get_simulation', {
        simulationId: SIMULATION_ID,
      });

      expect(answer).toMatchObject({
        state: 'DONE',
        outcome: { warning: expect.any(String), notes: [] },
      });
    });
  });

  it('answers a revision conflict without retrying the edit', async () => {
    const conflict = {
      code: 'SIMULATION_REVISION_CONFLICT',
      message: 'Esta simulação foi alterada em outro lugar.',
      details: {},
    };
    await bench({
      [`PATCH ${BASE}/simulations/${SIMULATION_ID}`]: {
        status: 409,
        body: conflict,
      },
    });

    const { isError, text } = await tools.call('edit_simulation', {
      simulationId: SIMULATION_ID,
      revision: 1,
      terms: { kind: 'OFFER', offerId: OFFER_ID },
      investment,
    });

    expect(isError).toBe(true);
    expect(JSON.parse(text)).toEqual(conflict);
    expect(tools.requests).toHaveLength(1);
  });

  it('refuses an edit that omits the curve, which would clear it', async () => {
    await bench();

    const { isError, text } = await tools.call('edit_simulation', {
      simulationId: SIMULATION_ID,
      revision: 1,
      terms: { kind: 'OFFER', offerId: OFFER_ID },
      investment: { principal: '1.00', investmentDate: '2026-12-21' },
    });

    expect(isError).toBe(true);
    expect(text).toContain('curveId');
    expect(tools.requests).toHaveLength(0);
  });

  it('lists monthly balances', async () => {
    const month = {
      month: '2027-01',
      businessDays: 20,
      monthGrossEarnings: '1.00',
      accumulatedGrossEarnings: '2.00',
      closingGrossBalance: '3.00',
    };
    await bench({
      [WORKSPACE]: { body: simulationAnswer() },
      [`GET ${BASE}/simulations/${SIMULATION_ID}/monthly-balances`]: {
        body: { items: [month] },
      },
    });

    const { answer } = await tools.call('list_monthly_balances', {
      simulationId: SIMULATION_ID,
    });

    expect(answer).toMatchObject({
      outcome: { warning: null, months: [month] },
    });
  });

  it('compares as soon as nothing is being calculated', async () => {
    const compared = [
      { ...simulationAnswer(), standing: null },
      {
        ...simulationAnswer({ status: 'INVALID', isSettled: false }),
        standing: null,
      },
    ];
    await bench({
      [`GET ${BASE}/simulation-comparisons?ids=${SIMULATION_ID}%2C${OFFER_ID}`]:
        {
          body: {
            isSettled: false,
            areAmountsComparable: false,
            simulations: compared,
          },
        },
    });

    const { answer } = await tools.call('compare_simulations', {
      simulationIds: [SIMULATION_ID, OFFER_ID],
    });

    expect(answer).toMatchObject({
      state: 'DONE',
      outcome: {
        isSettled: false,
        warnings: [
          expect.stringContaining('provisional'),
          expect.stringContaining('annual returns'),
        ],
      },
    });
    expect(tools.requests).toHaveLength(1);
  });

  describe('comparing on a market forecast', () => {
    const forecast = {
      surveyDate: '2026-12-18',
      startDate: '2026-12-01',
      endDate: '2030-12-31',
    };
    const reading = (assumedValues: {
      forecast: typeof forecast | null;
      heldFrom: string | null;
    }) => ({
      id: OFFER_ID,
      name: 'Curve',
      deleted: false,
      lastIntervalEnd: '2026-11-30',
      assumedValues,
    });
    const FIXED_RATE = null;
    const DECLARED = reading({ forecast: null, heldFrom: null });
    const HELD = reading({ forecast: null, heldFrom: '2026-12-01' });
    const FORECAST = reading({ forecast, heldFrom: null });
    const FORECAST_THEN_HELD = reading({ forecast, heldFrom: '2031-01-01' });

    const warningsOf = async (
      ...curves: (ReturnType<typeof reading> | null)[]
    ) => {
      await bench({
        [`GET ${BASE}/simulation-comparisons?ids=${SIMULATION_ID}%2C${OFFER_ID}`]:
          {
            body: {
              isSettled: true,
              areAmountsComparable: true,
              simulations: curves.map((curve) => ({
                ...simulationAnswer(),
                curve,
                standing: null,
              })),
            },
          },
      });
      const { answer } = await tools.call('compare_simulations', {
        simulationIds: [SIMULATION_ID, OFFER_ID],
      });
      return (answer as { outcome: { warnings: string[] } }).outcome.warnings;
    };

    it.each([
      ['a fixed rate', [FORECAST, FIXED_RATE]],
      ['a curve that declares every value', [FORECAST, DECLARED]],
      ['another forecast', [FORECAST, FORECAST_THEN_HELD]],
    ])('says nothing of held values against %s', async (_, curves) => {
      const [warning, ...others] = await warningsOf(...curves);

      expect(warning).toContain('follow a market forecast');
      expect(warning).not.toContain('holds');
      expect(others).toEqual([]);
    });

    it('counts only the simulations that hold their last value', async () => {
      const [warning] = await warningsOf(FORECAST, HELD, FIXED_RATE);

      expect(warning).toContain('Among the current results, 1 follow');
      expect(warning).toContain('1 assume the last value');
    });

    it('leaves out the outdated results, which it calls provisional', async () => {
      const outdated = simulationAnswer({
        status: 'INVALID',
        isSettled: false,
      });
      await bench({
        [`GET ${BASE}/simulation-comparisons?ids=${SIMULATION_ID}%2C${OFFER_ID}`]:
          {
            body: {
              isSettled: false,
              areAmountsComparable: true,
              simulations: [
                { ...simulationAnswer(), curve: HELD, standing: null },
                { ...outdated, curve: FORECAST, standing: null },
              ],
            },
          },
      });

      const { answer } = await tools.call('compare_simulations', {
        simulationIds: [SIMULATION_ID, OFFER_ID],
      });

      expect(answer).toMatchObject({
        outcome: { warnings: [expect.stringContaining('provisional')] },
      });
    });

    it('does not warn when no simulation follows a forecast', async () => {
      expect(await warningsOf(HELD, FIXED_RATE)).toEqual([]);
    });
  });

  it('saves own terms apart from the offers, then the simulation that uses them', async () => {
    const terms = {
      titleType: 'CDB',
      maturityDate: '2028-12-21',
      redemptionTerms: { kind: 'AT_MATURITY' },
      remunerationTerms: { kind: 'PREFIXED', rate: '0.12' },
    };
    await bench({
      [`POST ${BASE}/offers/simulation-scoped`]: {
        body: { offerId: OFFER_ID },
      },
      [`POST ${BASE}/simulations`]: { body: { simulationId: SIMULATION_ID } },
      [WORKSPACE]: { body: simulationAnswer() },
    });

    const { answer } = await tools.call('create_simulation', {
      terms: { kind: 'OWN', ...terms },
      investment,
    });

    expect(answer).toMatchObject({ state: 'DONE' });
    expect(tools.requests).toEqual([
      { route: `POST ${BASE}/offers/simulation-scoped`, body: terms },
      {
        route: `POST ${BASE}/simulations`,
        body: { offerId: OFFER_ID, investment },
      },
      { route: WORKSPACE, body: null },
    ]);
  });

  it('saves and names terms as an offer in one request', async () => {
    const route = `POST ${BASE}/offers/${OFFER_ID}/move-to-catalog`;
    await bench({ [route]: {} });

    const { answer } = await tools.call('save_terms_as_offer', {
      offerId: OFFER_ID,
      revision: 1,
      name: 'CDB do banco',
    });

    expect(answer).toEqual({ offerId: OFFER_ID });
    expect(tools.requests).toEqual([
      { route, body: { revision: 1, name: 'CDB do banco' } },
    ]);
  });

  it('sends only the offer fields that change, and null to clear one', async () => {
    const route = `PATCH ${BASE}/offers/${OFFER_ID}`;
    await bench({ [route]: {} });

    const { answer } = await tools.call('edit_offer', {
      offerId: OFFER_ID,
      revision: 3,
      name: null,
    });

    expect(answer).toEqual({ editedOfferId: OFFER_ID });
    expect(tools.requests).toEqual([
      { route, body: { revision: 3, name: null } },
    ]);
  });

  it('lists curves, dropping an index that was not given', async () => {
    const curve = {
      id: OFFER_ID,
      index: 'CDI',
      name: 'CDI',
      description: null,
      origin: 'SYSTEM',
      revision: 1,
      coverage: { startDate: '2026-01-01', endDate: '2026-12-31' },
      forecast: null,
    };
    await bench({ [`GET ${BASE}/curves`]: { body: [curve] } });

    const { answer } = await tools.call('list_curves');

    expect(answer).toEqual({ items: [curve] });
  });

  it('keeps the curve intervals when an edit leaves them out', async () => {
    const route = `PATCH ${BASE}/curves/${OFFER_ID}`;
    await bench({ [route]: {} });

    await tools.call('edit_curve', {
      curveId: OFFER_ID,
      revision: 2,
      name: 'CDI pessimista',
    });

    expect(tools.requests).toEqual([
      { route, body: { revision: 2, name: 'CDI pessimista' } },
    ]);
  });

  it('sends only the filters given', async () => {
    const route = `GET ${BASE}/offers?q=Banco+%26+Cia&page=2&pageSize=20`;
    await bench({
      [route]: { body: { items: [], total: 0, page: 2, pageSize: 20 } },
    });

    const { isError } = await tools.call('list_offers', {
      q: 'Banco & Cia',
      page: 2,
    });

    expect(isError).toBe(false);
  });

  const PLAN = `${BASE}/investment-plans/${PLAN_ID}`;
  const planAnswer = (status = {}) => ({
    id: PLAN_ID,
    name: 'Reserva',
    description: null,
    revision: 2,
    simulationCount: 2,
    availableSimulationSlots: 48,
    status: {
      calculatingCount: 0,
      pendingIssueCount: 0,
      outdatedResultCount: 0,
      isSettled: true,
      ...status,
    },
    totals: null,
  });

  it('removes simulations one by one before adding others', async () => {
    const added = [OFFER_ID];
    await bench({
      [`DELETE ${PLAN}/simulations/${SIMULATION_ID}`]: {},
      [`DELETE ${PLAN}/simulations/${PLAN_ID}`]: {},
      [`POST ${PLAN}/simulations`]: {},
      [`GET ${PLAN}`]: { body: planAnswer() },
    });

    const { answer } = await tools.call('change_plan_simulations', {
      investmentPlanId: PLAN_ID,
      add: added,
      remove: [SIMULATION_ID, PLAN_ID],
    });

    expect(answer).toMatchObject({ state: 'DONE', outcome: { warnings: [] } });
    expect(tools.requests).toEqual([
      { route: `DELETE ${PLAN}/simulations/${SIMULATION_ID}`, body: null },
      { route: `DELETE ${PLAN}/simulations/${PLAN_ID}`, body: null },
      { route: `POST ${PLAN}/simulations`, body: { simulationIds: added } },
      { route: `GET ${PLAN}`, body: null },
    ]);
  });

  it('answers a plan with outdated results at once, with warnings', async () => {
    await bench({
      [`GET ${PLAN}`]: {
        body: planAnswer({ outdatedResultCount: 1, isSettled: false }),
      },
    });

    const { answer } = await tools.call('get_investment_plan', {
      investmentPlanId: PLAN_ID,
    });

    expect(answer).toMatchObject({
      state: 'DONE',
      outcome: {
        warnings: [
          expect.stringContaining('provisional'),
          expect.stringContaining('outdated result: 1'),
        ],
      },
    });
    expect(tools.requests).toHaveLength(1);
  });
});
