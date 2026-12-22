import { ToolTestBench } from '@investflow/shared-mcp/testing';
import { InvestmentSimulatorMcpModule } from '../investment-simulator-mcp.module';
import {
  OFFER_ID,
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
      offerId: OFFER_ID,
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
      offerId: OFFER_ID,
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
      offerId: OFFER_ID,
      investment: { principal: '1.00', investmentDate: '2026-12-21' },
    });

    expect(isError).toBe(true);
    expect(text).toContain('curveId');
    expect(tools.requests).toHaveLength(0);
  });

  it('lists monthly balances without their days', async () => {
    const month = {
      month: '2027-01',
      businessDays: 20,
      monthGrossEarnings: '1',
      accumulatedGrossEarnings: '2',
      closingGrossBalance: '3',
    };
    await bench({
      [WORKSPACE]: { body: simulationAnswer() },
      [`GET ${BASE}/simulations/${SIMULATION_ID}/monthly-balances`]: {
        body: { items: [{ ...month, days: [{ date: '2027-01-04' }] }] },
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
      outcome: { isSettled: false },
    });
    expect(tools.requests).toHaveLength(1);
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
});
