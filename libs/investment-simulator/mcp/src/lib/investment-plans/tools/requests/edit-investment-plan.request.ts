import { ToolRequest } from '@investflow/shared-mcp';
import { z } from 'zod';

export class EditInvestmentPlanRequest extends ToolRequest({
  investmentPlanId: z.uuid().describe('From list_investment_plans'),
  revision: z
    .int()
    .min(1)
    .describe('Of the plan, as last read with get_investment_plan'),
  name: z.string().min(1).max(100).optional().describe('Omit to keep it'),
  description: z
    .string()
    .max(500)
    .nullish()
    .describe('Null clears it; omit to keep it'),
}) {}
