import { amount, calendarDate, ToolRequest } from '@investflow/shared-mcp';
import { z } from 'zod';

export class InvestmentRequest extends ToolRequest({
  principal: amount,
  investmentDate: calendarDate.describe(
    'YYYY-MM-DD; a Brazilian business day before the maturity',
  ),
  // Required even when null: the API clears a curve that is left out.
  curveId: z
    .uuid()
    .nullable()
    .describe(
      "Curve with the index values to assume, from the remuneration kind's curves in " +
        'get_simulation_options. Null for PREFIXED, required for the other kinds',
    ),
}) {}
