import { amount, calendarDate, ToolRequest } from '@investflow/shared-mcp';
import { z } from 'zod';

export class InvestmentRequest extends ToolRequest({
  principal: amount,
  investmentDate: calendarDate.describe(
    'YYYY-MM-DD; a Brazilian business day before the maturity. For TREASURY_BOND, the day ' +
      'the purchase settles',
  ),
  // Required even when null: the API clears a curve that is left out.
  curveId: z
    .uuid()
    .nullable()
    .describe(
      "Curve with the values to assume for the offer's index (CDI, SELIC, or IPCA), from " +
        'list_curves or create_curve. Null for PREFIXED, required for the other kinds',
    ),
}) {}
