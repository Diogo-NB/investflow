import { InvestFlowTool } from '@investflow/shared-mcp';
import { Injectable } from '@nestjs/common';
import { IndexHistoryApi } from '../api/index-history-api';
import { indexHistory } from '../api/index-history.schema';
import { EconomicIndexRequest } from './requests/economic-index.request';

@Injectable()
export class IndexHistoryTools {
  constructor(private readonly histories: IndexHistoryApi) {}

  @InvestFlowTool({
    name: 'get_index_history',
    title: 'Ver valores publicados do índice',
    description:
      'Reads every published value of the CDI, the Selic (effective rate, Selic Over), or the ' +
      'IPCA that simulations use, by period: each value holds from startDate to endDate. Use it ' +
      'when the user asks which past values a simulation rests on, or for CDI and Selic values ' +
      'older than the ones list_index_values has; for one day or a period, that tool answers ' +
      'less. Values are decimal fractions: a rate per year for CDI and SELIC, the change in ' +
      'each month for IPCA. Nobody can change them, and a simulation that needs dates before ' +
      'coverage.startDate cannot be calculated. They hold nothing expected: for what comes after ' +
      'coverage.endDate, read get_index_forecast with marketForecast.id. create_simulation ' +
      'reads them by itself, so this is not needed before it.',
    effect: 'read',
    output: indexHistory,
  })
  get({ index }: EconomicIndexRequest) {
    return this.histories.get(index);
  }
}
