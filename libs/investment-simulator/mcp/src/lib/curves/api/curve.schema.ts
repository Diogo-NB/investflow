import { calendarDate } from '@investflow/shared-mcp';
import { z } from 'zod';

export const economicIndex = z.enum(['CDI', 'SELIC', 'IPCA']);

export const curve = z.object({
  id: z.string(),
  index: economicIndex,
  name: z.string(),
  description: z.string().nullable(),
  origin: z.enum(['SYSTEM', 'OWN']),
  revision: z.int(),
  coverage: z
    .object({ startDate: calendarDate, endDate: calendarDate })
    .describe('Dates with declared values; the last value holds afterwards'),
});
