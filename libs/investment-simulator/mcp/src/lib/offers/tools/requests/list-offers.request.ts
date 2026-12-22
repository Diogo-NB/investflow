import { pageRequest, ToolRequest } from '@investflow/shared-mcp';
import { z } from 'zod';
import { titleType } from '../../api/offer.schema';

export class ListOffersRequest extends ToolRequest({
  q: z
    .string()
    .max(100)
    .optional()
    .describe('Part of the offer or issuer name'),
  titleType: titleType
    .optional()
    .describe('LCI and LCA are exempt from income tax; CDB is not'),
  origin: z
    .enum(['SYSTEM', 'OWN'])
    .optional()
    .describe("OWN: only the user's; SYSTEM: only the shared ones"),
  ...pageRequest,
}) {}
