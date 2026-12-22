import { ToolRequest } from '@investflow/shared-mcp';
import { z } from 'zod';

export class SaveTermsAsOfferRequest extends ToolRequest({
  offerId: z
    .uuid()
    .describe('offer.id from get_simulation, when its scope is SIMULATION'),
  revision: z
    .int()
    .min(1)
    .describe('offer.revision, as last read with get_simulation'),
  name: z
    .string()
    .max(100)
    .optional()
    .describe('How the user wants to call the offer, if they said'),
}) {}
