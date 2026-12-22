import { ToolRequest } from '@investflow/shared-mcp';
import { z } from 'zod';
import { InvestmentRequest } from './investment.request';

export class CreateSimulationRequest extends ToolRequest({
  offerId: z
    .uuid()
    .describe('From list_offers, get_simulation_options, or create_offer'),
  investment: InvestmentRequest.schema,
}) {}
