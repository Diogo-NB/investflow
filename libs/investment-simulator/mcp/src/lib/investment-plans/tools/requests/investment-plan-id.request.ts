import { ToolRequest } from '@investflow/shared-mcp';
import { z } from 'zod';

export class InvestmentPlanIdRequest extends ToolRequest({
  investmentPlanId: z
    .uuid()
    .describe('From list_investment_plans or create_investment_plan'),
}) {}
