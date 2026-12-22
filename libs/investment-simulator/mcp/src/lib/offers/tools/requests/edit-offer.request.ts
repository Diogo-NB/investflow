import { calendarDate, ToolRequest } from '@investflow/shared-mcp';
import { z } from 'zod';
import { redemptionTerms, remunerationTerms } from '../../api/offer.schema';

export class EditOfferRequest extends ToolRequest({
  offerId: z.uuid().describe('From list_offers, with origin OWN'),
  revision: z
    .int()
    .min(1)
    .describe('As last read with get_offer or list_offers'),
  name: z.string().max(100).nullish().describe('Null clears it'),
  issuerName: z
    .string()
    .max(100)
    .nullish()
    .describe('The issuing bank; null clears it'),
  maturityDate: calendarDate.optional(),
  redemptionTerms: redemptionTerms.optional(),
  remunerationTerms: remunerationTerms.optional(),
}) {}
