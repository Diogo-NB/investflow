import { toolResult, type InvestFlowApi } from '@investflow/shared-mcp';
import type { McpServer } from '@modelcontextprotocol/server';

export function registerGetSimulationOptionsTool(
  server: McpServer,
  api: InvestFlowApi,
): void {
  server.registerTool(
    'get_simulation_options',
    {
      title: 'Opções de simulação',
      description:
        'Lists what the user can simulate in InvestFlow, a Brazilian fixed-income simulator: ' +
        'the offers (CDB, LCI, LCA) and index curves visible to them, with their ids, the ' +
        'supported title and remuneration types, and the IOF and income tax rules. ' +
        'Rates are decimal strings and dates are YYYY-MM-DD. An offer or remuneration with ' +
        'an unsupportedReason cannot be simulated.',
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    () => toolResult(() => api.get('/investment-simulator/simulation-options')),
  );
}
