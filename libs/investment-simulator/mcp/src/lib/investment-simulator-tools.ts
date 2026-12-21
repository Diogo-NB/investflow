import type { InvestFlowApi } from '@investflow/shared-mcp';
import type { McpServer } from '@modelcontextprotocol/server';
import { registerGetSimulationOptionsTool } from './simulations/get-simulation-options.tool';

export function registerInvestmentSimulatorTools(
  server: McpServer,
  api: InvestFlowApi,
): void {
  registerGetSimulationOptionsTool(server, api);
}
