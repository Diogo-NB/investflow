import { ToolTestBench } from '@investflow/shared-mcp/testing';
import { InvestmentSimulatorMcpModule } from '../investment-simulator-mcp.module';
import {
  forecastAnswer,
  OFFER_ID,
  PLAN_ID,
  resultAnswer,
  SIMULATION_ID,
  simulationAnswer,
} from './simulation-answer.fixture';

const BASE = '/investment-simulator';
const WORKSPACE = `GET ${BASE}/simulation-workspaces/${SIMULATION_ID}`;
const amountAndDate = {
  principal: '10000.00',
  investmentDate: '2026-12-21',
};
const investment = { ...amountAndDate, indexValues: null };
const savedInvestment = {
  ...amountAndDate,
  forecastId: null,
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
        body: { offerId: OFFER_ID, investment: savedInvestment },
      },
      { route: WORKSPACE, body: null },
    ]);
  });

  it.each([
    ['MARKET', {}, {}],
    ['FORECAST', { forecastId: PLAN_ID }, { forecastId: PLAN_ID }],
  ])('simulates with the index values of %s', async (kind, chosen, sent) => {
    const route = `POST ${BASE}/simulations`;
    await bench({
      [route]: { body: { simulationId: SIMULATION_ID } },
      [WORKSPACE]: { body: simulationAnswer() },
    });

    await tools.call('create_simulation', {
      terms: { kind: 'OFFER', offerId: OFFER_ID },
      investment: { ...amountAndDate, indexValues: { kind, ...chosen } },
    });

    expect(tools.requests[0]).toEqual({
      route,
      body: { offerId: OFFER_ID, investment: { ...savedInvestment, ...sent } },
    });
  });

  it.each([
    ['2026-12-24', [expect.stringContaining('own forecast "Queda lenta"')]],
    // It matured on published values alone.
    [null, []],
  ])(
    "says when a result uses the user's forecast from %s",
    async (usedFrom, notes) => {
      await bench({
        [WORKSPACE]: {
          body: {
            ...simulationAnswer(),
            forecast: forecastAnswer({
              origin: 'OWN',
              name: 'Queda lenta',
              usedFrom,
            }),
          },
        },
      });

      const { answer } = await tools.call('get_simulation', {
        simulationId: SIMULATION_ID,
      });

      expect(answer).toMatchObject({ outcome: { notes } });
    },
  );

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
      forecast: forecastAnswer({
        usedFrom: '2026-12-01',
        heldFrom: '2031-01-01',
      }),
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
          expect.stringContaining('expects, surveyed on 2026-12-18'),
          expect.stringContaining('From 2031-01-01'),
        ],
      },
    });
  });

  it('says when a bond is paid and how it is corrected', async () => {
    const answered = simulationAnswer();
    const simulation = {
      ...answered,
      terms: {
        ...answered.terms,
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
    const forecast = forecastAnswer({ usedFrom: '2026-12-01' });
    const priceIndexUpdate = {
      index: 'IPCA',
      dayOfMonth: 15,
      indexLagMonths: 1,
    };

    it.each([
      ['CDI to IPCA', 'INVALID', { forecast, priceIndexUpdate }],
      ['IPCA to CDI', 'INVALID', { forecast }],
      [
        'a failed calculation',
        'FAILED',
        {
          forecast,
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

  it('refuses an edit that omits the index values, which would reset them', async () => {
    await bench();

    const { isError, text } = await tools.call('edit_simulation', {
      simulationId: SIMULATION_ID,
      revision: 1,
      terms: { kind: 'OFFER', offerId: OFFER_ID },
      investment: { principal: '1.00', investmentDate: '2026-12-21' },
    });

    expect(isError).toBe(true);
    expect(text).toContain('indexValues');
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

  describe('comparing on a forecast', () => {
    const usedFrom = '2026-12-01';
    const FIXED_RATE = {};
    const MARKET = { forecast: forecastAnswer({ usedFrom }) };
    const MARKET_THEN_HELD = {
      forecast: forecastAnswer({ usedFrom, heldFrom: '2031-01-01' }),
    };
    // Before the first survey, the last published value holds.
    const HELD = { forecast: forecastAnswer({ heldFrom: usedFrom }) };
    const own = (name: string, from: string | null) => ({
      forecast: forecastAnswer({ origin: 'OWN', name, usedFrom: from }),
    });

    const warningsOf = async (...compared: object[]) => {
      const simulations = compared.map((values) => ({
        ...simulationAnswer(),
        ...values,
        standing: null,
      }));
      await bench({
        [`GET ${BASE}/simulation-comparisons?ids=${SIMULATION_ID}%2C${OFFER_ID}`]:
          {
            body: {
              isSettled: simulations.every(({ isSettled }) => isSettled),
              areAmountsComparable: true,
              simulations,
            },
          },
      });
      const { answer } = await tools.call('compare_simulations', {
        simulationIds: [SIMULATION_ID, OFFER_ID],
      });
      return (answer as { outcome: { warnings: string[] } }).outcome.warnings;
    };

    it.each([
      ['a fixed rate', [MARKET, FIXED_RATE]],
      ['a forecast whose last value holds', [MARKET, MARKET_THEN_HELD]],
    ])('says nothing of held values against %s', async (_, compared) => {
      const [warning, ...others] = await warningsOf(...compared);

      expect(warning).toContain('follow what the market expects');
      expect(warning).not.toContain('holds');
      expect(others).toEqual([]);
    });

    it('counts only the simulations that hold their last value', async () => {
      const [warning] = await warningsOf(MARKET, HELD, FIXED_RATE);

      expect(warning).toContain('Among the current results, 1 follow');
      expect(warning).toContain('1 assume the last value');
    });

    it("names the user's forecasts, also with nobody on the market's", async () => {
      const warnings = await warningsOf(
        own('Queda', '2026-12-24'),
        own('Queda', '2026-12-24'),
        own('Já publicada', null),
      );

      expect(warnings).toEqual([
        expect.stringMatching(/results, 2 follow the user's own .*\("Queda"\)/),
      ]);
    });

    it('leaves out the outdated results, which it calls provisional', async () => {
      const outdated = { status: 'INVALID', isSettled: false };

      const warnings = await warningsOf(HELD, {
        ...simulationAnswer(outdated),
        ...MARKET,
      });

      expect(warnings).toEqual([expect.stringContaining('provisional')]);
    });

    it('does not warn when no simulation follows a forecast', async () => {
      expect(await warningsOf(HELD, FIXED_RATE)).toEqual([]);
    });
  });

  it('sends own terms and the investment in one create request', async () => {
    const terms = {
      titleType: 'CDB',
      maturityDate: '2028-12-21',
      redemptionTerms: { kind: 'AT_MATURITY' },
      remunerationTerms: { kind: 'PREFIXED', rate: '0.12' },
    };
    await bench({
      [`POST ${BASE}/simulations`]: { body: { simulationId: SIMULATION_ID } },
      [WORKSPACE]: { body: simulationAnswer() },
    });

    const { answer } = await tools.call('create_simulation', {
      terms: { kind: 'OWN', ...terms },
      investment,
    });

    expect(answer).toMatchObject({ state: 'DONE' });
    expect(tools.requests).toEqual([
      {
        route: `POST ${BASE}/simulations`,
        body: { ownTerms: terms, investment: savedInvestment },
      },
      { route: WORKSPACE, body: null },
    ]);
  });

  it('replaces own terms and investment in one edit request', async () => {
    const { terms } = simulationAnswer();
    const ownTerms = {
      ...terms,
      remunerationTerms: { kind: 'PREFIXED', rate: '0.13' },
    };
    const route = `PATCH ${BASE}/simulations/${SIMULATION_ID}`;
    await bench({
      [route]: {},
      [WORKSPACE]: {
        body: { ...simulationAnswer(), offer: null, terms: ownTerms },
      },
    });

    const { answer } = await tools.call('edit_simulation', {
      simulationId: SIMULATION_ID,
      revision: 1,
      terms: { kind: 'OWN', ...ownTerms, basedOnOfferId: null },
      investment,
    });

    expect(answer).toMatchObject({
      state: 'DONE',
      outcome: { offer: null, terms: ownTerms },
    });
    expect(tools.requests).toEqual([
      {
        route,
        body: {
          revision: 1,
          basedOnOfferId: null,
          ownTerms,
          investment: savedInvestment,
        },
      },
      { route: WORKSPACE, body: null },
    ]);
  });

  describe('the issuer and the original offer of own terms being edited', () => {
    const route = `PATCH ${BASE}/simulations/${SIMULATION_ID}`;
    const { terms } = simulationAnswer();
    const kept = { issuerName: 'Banco X', basedOnOfferId: OFFER_ID };
    const edit = (identification: Record<string, unknown>) =>
      tools.call('edit_simulation', {
        simulationId: SIMULATION_ID,
        revision: 1,
        terms: { kind: 'OWN', ...terms, ...identification },
        investment,
      });

    it.each(['issuerName', 'basedOnOfferId'])(
      'saves nothing when %s is missing',
      async (field) => {
        await bench({ [route]: {}, [WORKSPACE]: { body: simulationAnswer() } });

        const { isError, text } = await edit({ ...kept, [field]: undefined });

        expect(isError).toBe(true);
        expect(text).toContain(field);
        expect(tools.requests).toEqual([]);
      },
    );

    it.each([
      ['keeps them', kept],
      ['clears them with null', { issuerName: null, basedOnOfferId: null }],
    ])('%s', async (_, identification) => {
      await bench({ [route]: {}, [WORKSPACE]: { body: simulationAnswer() } });

      await edit(identification);

      const { issuerName, basedOnOfferId } = identification;
      expect(tools.requests[0].body).toMatchObject({
        basedOnOfferId,
        ownTerms: { issuerName },
      });
    });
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

  it('reads the published values of an index', async () => {
    const history = {
      index: 'CDI',
      coverage: { startDate: '2024-01-02', endDate: '2026-12-23' },
      intervals: [
        { startDate: '2024-01-02', endDate: '2026-12-23', value: '0.1165' },
      ],
      marketForecast: { id: PLAN_ID },
    };
    await bench({ [`GET ${BASE}/indexes/CDI`]: { body: history } });

    const { answer } = await tools.call('get_index_history', { index: 'CDI' });

    expect(answer).toEqual(history);
  });

  describe('index forecasts', () => {
    const FORECASTS = `${BASE}/index-forecasts`;
    const FORECAST = `${FORECASTS}/${PLAN_ID}`;
    const steps = [{ startDate: '2027-03-01', value: '0.0045' }];
    const repeated = {
      startDate: '2026-12-01',
      endDate: '2027-02-28',
      value: '0.0018',
    };
    const forecast = ({
      index,
      held,
      origin = 'OWN',
    }: {
      readonly index: string;
      readonly held: typeof repeated | null;
      readonly origin?: string;
    }) => ({
      id: PLAN_ID,
      index,
      name: 'Inflação teimosa',
      origin,
      survey: null,
      revision: 1,
      steps,
      valuesUsed: {
        publishedThrough: '2026-11-30',
        published: [{ ...repeated, startDate: '2020-01-01' }],
        repeated: held,
        expected: [{ ...steps[0], endDate: null }],
      },
      heldValue: { value: '0.0045', annualEquivalent: '0.0554' },
    });

    it('creates one and warns about the IPCA months it repeats', async () => {
      await bench({
        [`POST ${FORECASTS}`]: { body: { forecastId: PLAN_ID } },
        [`GET ${FORECAST}`]: {
          body: forecast({ index: 'IPCA', held: repeated }),
        },
      });
      const input = { index: 'IPCA', name: 'Inflação teimosa', steps };

      const { answer } = await tools.call('create_index_forecast', input);

      expect(answer).toMatchObject({
        state: 'DONE',
        reference: { forecastId: PLAN_ID },
        outcome: { warning: expect.stringContaining('step from 2026-12-01') },
      });
      expect(JSON.stringify(answer)).not.toContain('2020-01-01');
      expect(tools.requests[0]).toEqual({
        route: `POST ${FORECASTS}`,
        body: input,
      });
    });

    it('does not repeat a creation it could not read back', async () => {
      await bench({
        [`POST ${FORECASTS}`]: { body: { forecastId: PLAN_ID } },
        [`GET ${FORECAST}`]: { status: 500, body: {} },
      });

      const { isError, answer } = await tools.call('create_index_forecast', {
        index: 'IPCA',
        name: 'x',
        steps,
      });

      expect(isError).toBe(false);
      expect(answer).toMatchObject({
        state: 'UNREADABLE',
        reference: { forecastId: PLAN_ID },
      });
    });

    it.each([
      ['a rate held until it changes', 'CDI', repeated, 'OWN'],
      ['an IPCA that starts right away', 'IPCA', null, 'OWN'],
      ["the market's, which nobody can edit", 'IPCA', repeated, 'SYSTEM'],
    ])('has no warning for %s', async (_, index, held, origin) => {
      await bench({
        [`GET ${FORECAST}`]: { body: forecast({ index, held, origin }) },
      });

      const { answer } = await tools.call('get_index_forecast', {
        forecastId: PLAN_ID,
      });

      expect(answer).toMatchObject({ warning: null });
    });

    it('answers a deletion refused because simulations use it', async () => {
      const inUse = {
        code: 'INDEX_FORECAST_IN_USE',
        message: '1 simulação usa esta previsão.',
        details: { simulationCount: 1 },
      };
      await bench({ [`DELETE ${FORECAST}`]: { status: 409, body: inUse } });

      const { isError, text } = await tools.call('delete_index_forecast', {
        forecastId: PLAN_ID,
      });

      expect(isError).toBe(true);
      expect(JSON.parse(text)).toEqual(inUse);
    });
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
