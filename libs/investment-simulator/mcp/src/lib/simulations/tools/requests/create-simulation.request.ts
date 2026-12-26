import { ToolRequest } from '@investflow/shared-mcp';
import { InvestmentRequest } from './investment.request';
import { newSimulationTerms } from './simulation-terms';

export class CreateSimulationRequest extends ToolRequest({
  terms: newSimulationTerms,
  investment: InvestmentRequest.schema,
}) {}
