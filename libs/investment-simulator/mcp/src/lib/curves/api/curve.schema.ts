import { calendarDate, fraction } from '@investflow/shared-mcp';
import { z } from 'zod';

export const economicIndex = z.enum(['CDI', 'SELIC', 'IPCA']);

export const curveInterval = z.object({
  startDate: calendarDate,
  endDate: calendarDate.describe('YYYY-MM-DD, inclusive'),
  value: fraction.describe(
    'Decimal fraction, never a percentage. CDI and SELIC: rate per year, "0.105" is ' +
      '10.5% a year. IPCA: change in each month, "0.004" is 0.4% a month',
  ),
});

const curveDetails = z.object({
  id: z.string(),
  index: economicIndex,
  name: z.string(),
  description: z.string().nullable(),
  origin: z
    .enum(['SYSTEM', 'OWN'])
    .describe('SYSTEM curves are visible to everybody and read-only'),
  revision: z.int(),
});

export const curve = curveDetails.extend({
  coverage: z
    .object({ startDate: calendarDate, endDate: calendarDate })
    .describe('Dates with declared values; the last value holds afterwards'),
});

export const curveWithIntervals = curveDetails.extend({
  intervals: z
    .array(curveInterval)
    .describe('In date order; the last value holds after its end'),
});
