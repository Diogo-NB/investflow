import { pageRequest, ToolRequest } from '@investflow/shared-mcp';
import { z } from 'zod';

export class ListInvestmentPlansRequest extends ToolRequest({
  simulationId: z
    .uuid()
    .optional()
    .describe('Only the plans that include this simulation'),
  ...pageRequest,
}) {}
