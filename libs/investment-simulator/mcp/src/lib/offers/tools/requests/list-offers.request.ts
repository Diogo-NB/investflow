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
    .describe(
      'CDB and TREASURY_BOND (Tesouro Direto) pay income tax by term; LCI and LCA pay 5% when invested from 2027-01-01 ' +
        'and are exempt when invested earlier',
    ),
  origin: z
    .enum(['SYSTEM', 'OWN'])
    .optional()
    .describe("OWN: only the user's; SYSTEM: only the shared ones"),
  ...pageRequest,
}) {}
