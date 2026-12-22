import { ToolRequest } from '@investflow/shared-mcp';
import { z } from 'zod';
import { InvestmentRequest } from './investment.request';

export class EditSimulationRequest extends ToolRequest({
  simulationId: z.uuid().describe('From list_simulations'),
  revision: z
    .int()
    .min(1)
    .describe('simulation.revision, as last read with get_simulation'),
  offerId: z.uuid().describe('offer.id, or another offer to simulate'),
  investment: InvestmentRequest.schema,
}) {}
