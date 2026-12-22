import { ToolRequest } from '@investflow/shared-mcp';
import { z } from 'zod';

export class CreateInvestmentPlanRequest extends ToolRequest({
  name: z.string().min(1).max(100).describe('How the user calls it'),
  description: z.string().max(500).optional().describe('What the plan is for'),
  simulationIds: z
    .array(z.uuid())
    .max(50)
    .optional()
    .describe('Distinct ids from create_simulation or list_simulations'),
}) {}
