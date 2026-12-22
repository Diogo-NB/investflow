import { ToolRequest } from '@investflow/shared-mcp';
import { z } from 'zod';

export class ChangePlanSimulationsRequest extends ToolRequest({
  investmentPlanId: z.uuid().describe('From list_investment_plans'),
  add: z
    .array(z.uuid())
    .max(50)
    .default([])
    .describe('Distinct ids from create_simulation or list_simulations'),
  remove: z
    .array(z.uuid())
    .max(50)
    .default([])
    .describe('Ids from list_simulations with this investmentPlanId'),
}) {}
