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
    'To keep the index values read with get_simulation: MARKET when forecast.origin is ' +
      'SYSTEM, FORECAST with forecast.id when it is OWN, CURVE with curve.id when curve is not ' +
      'null, null when both are null',
  ),
}) {}
