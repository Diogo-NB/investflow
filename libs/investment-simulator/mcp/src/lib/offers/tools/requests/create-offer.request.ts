import { calendarDate, ToolRequest } from '@investflow/shared-mcp';
import { z } from 'zod';
import {
  redemptionTerms,
  remunerationTerms,
  titleType,
} from '../../api/offer.schema';

export class CreateOfferRequest extends ToolRequest({
  titleType,
  name: z.string().max(100).optional().describe('How the user calls it'),
  issuerName: z
    .string()
    .max(100)
    .optional()
    .describe('The issuing bank; ignored for TREASURY_BOND'),
  maturityDate: calendarDate,
  redemptionTerms: redemptionTerms.strict(),
  remunerationTerms: remunerationTerms.strict(),
}) {}
