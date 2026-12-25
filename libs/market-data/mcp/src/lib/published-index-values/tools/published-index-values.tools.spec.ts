import { ToolTestBench } from '@investflow/shared-mcp/testing';
import { MarketDataMcpModule } from '../../market-data-mcp.module';

const VALUES = '/market-data/published-index-values';
const SATURDAY_VALUES = `GET ${VALUES}?index=USD_PTAX_SELL&startDate=2026-12-19&endDate=2026-12-19&page=1&pageSize=20`;
const saturday = {
  index: 'USD_PTAX_SELL',
  startDate: '2026-12-19',
  endDate: '2026-12-19',
};
const history = {
  index: 'USD_PTAX_SELL',
  unit: 'BRL_PER_USD',
  firstReferenceDate: '2026-12-14',
  items: [{ referenceDate: '2026-12-18', value: '5.6807' }],
  total: 1,
  page: 1,
  pageSize: 20,
};

describe('PublishedIndexValuesTools', () => {
  let tools: ToolTestBench;

  afterEach(async () => {
    vi.restoreAllMocks();
    await tools.close();
  });

  const bench = async (routes: Parameters<typeof ToolTestBench.create>[1]) =>
    (tools = await ToolTestBench.create(MarketDataMcpModule, routes));

  it('answers the latest dollar in its own unit', async () => {
    const dollar = {
      index: 'USD_PTAX_SELL',
      referenceDate: '2026-12-23',
      value: '5.6568',
      unit: 'BRL_PER_USD',
      changeFromPrevious: {
        value: '-0.00118301404',
        unit: 'FRACTION_OF_PREVIOUS_VALUE',
        previousReferenceDate: '2026-12-22',
      },
    };
    await bench({ [`GET ${VALUES}/latest`]: { body: { items: [dollar] } } });

    const { answer } = await tools.call('get_latest_index_values');

    expect(answer).toEqual({
      items: [
        {
          ...dollar,
          changeFromPrevious: {
            ...dollar.changeFromPrevious,
            value: '-0.001183',
          },
        },
      ],
    });
  });

  it('answers the values of the days asked for', async () => {
    await bench({ [SATURDAY_VALUES]: { body: history } });

    const { answer } = await tools.call('list_index_values', saturday);

    expect(answer).toEqual({ ...history, warning: null });
  });

  it.each([
    ['nothing is stored', null, 'no values'],
    ['the dates precede the stored ones', '2026-12-21', '2026-12-21'],
  ])('warns when %s', async (_, firstReferenceDate, expected) => {
    await bench({
      [SATURDAY_VALUES]: {
        body: { ...history, firstReferenceDate, items: [], total: 0 },
      },
    });

    const { answer } = await tools.call('list_index_values', saturday);

    expect(answer).toMatchObject({
      items: [],
      warning: expect.stringContaining(expected),
    });
  });

  it.each(['CDI', 'SELIC'])(
    'sends dates before the stored %s to its history, which can start earlier',
    async (index) => {
      const day = { index, startDate: '2026-12-19', endDate: '2026-12-19' };
      await bench({
        [SATURDAY_VALUES.replace('USD_PTAX_SELL', index)]: {
          body: {
            index,
            unit: 'FRACTION_PER_YEAR',
            firstReferenceDate: '2026-12-21',
            items: [],
            total: 0,
            page: 1,
            pageSize: 20,
          },
        },
      });

      const { answer } = await tools.call('list_index_values', day);

      expect(answer).toMatchObject({
        warning: expect.stringContaining('get_index_history'),
      });
    },
  );
});
