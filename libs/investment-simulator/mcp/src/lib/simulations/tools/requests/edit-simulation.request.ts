import { ToolRequest } from '@investflow/shared-mcp';
import { z } from 'zod';
import { InvestmentRequest } from './investment.request';
import { simulationTerms } from './simulation-terms';

export class EditSimulationRequest extends ToolRequest({
  simulationId: z.uuid().describe('From list_simulations'),
  revision: z
    .int()
    .min(1)
    .describe('simulation.revision, as last read with get_simulation'),
  terms: simulationTerms.describe(
    'OFFER with offer.id to keep the terms, with another offer to follow it instead, or with ' +
      'offer.basedOn.id to go back to the original one; OWN for new terms',
  ),
  investment: InvestmentRequest.schema.describe(
    'To keep the index values read with get_simulation: USER_FORECAST when userForecast is ' +
      'not null, MARKET when curve.followsMarket is true, CURVE with any other curve, null ' +
      'when both are null',
  ),
}) {}
