import { ToolRequest } from '@investflow/shared-mcp';
import { z } from 'zod';

export class OfferIdRequest extends ToolRequest({
  offerId: z
    .uuid()
    .describe('From list_offers; only offers with origin OWN can be deleted'),
}) {}
