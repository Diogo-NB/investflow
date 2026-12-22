import { ToolRequest } from '@investflow/shared-mcp';
import { InvestmentRequest } from './investment.request';
import { simulationTerms } from './simulation-terms';

export class CreateSimulationRequest extends ToolRequest({
  terms: simulationTerms,
  investment: InvestmentRequest.schema,
}) {}
