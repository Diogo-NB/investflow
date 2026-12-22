import { ToolRequest } from '@investflow/shared-mcp';
import { z } from 'zod';

export class SimulationComparisonRequest extends ToolRequest({
  simulationIds: z
    .array(z.uuid())
    .min(2)
    .max(6)
    .describe('Distinct ids from create_simulation or list_simulations'),
}) {}
