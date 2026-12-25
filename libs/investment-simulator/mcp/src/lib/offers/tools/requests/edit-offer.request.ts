import { calendarDate, ToolRequest } from '@investflow/shared-mcp';
import { z } from 'zod';
import { redemptionTerms, remunerationTerms } from '../../api/offer.schema';

export class EditOfferRequest extends ToolRequest({
  offerId: z
    .uuid()
    .describe(
      'From list_offers, with origin OWN, or offer.id from get_simulation when its scope is ' +
        'SIMULATION',
    ),
  revision: z
    .int()
    .min(1)
    .describe('Of the offer, as last read where its id came from'),
  name: z.string().max(100).nullish().describe('Null clears it'),
  issuerName: z
    .string()
    .max(100)
    .nullish()
    .describe('The issuing bank; ignored for a TREASURY_BOND; null clears it'),
  maturityDate: calendarDate.optional(),
  redemptionTerms: redemptionTerms.strict().optional(),
  remunerationTerms: remunerationTerms.strict().optional(),
}) {}
