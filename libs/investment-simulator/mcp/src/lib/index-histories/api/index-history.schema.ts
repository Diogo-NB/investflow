import { calendarDate, fraction } from '@investflow/shared-mcp';
import { z } from 'zod';

export const economicIndex = z.enum(['CDI', 'SELIC', 'IPCA']);

export const indexValue = fraction.describe(
  'Decimal fraction, never a percentage. CDI and SELIC: rate per year, "0.105" is ' +
    '10.5% a year. IPCA: change in each month, "0.004" is 0.4% a month',
);

export const indexHistory = z.object({
  index: economicIndex,
  coverage: z
    .object({ startDate: calendarDate, endDate: calendarDate })
    .describe('First and last dates with a published value'),
  intervals: z
    .array(
      z.object({
        startDate: calendarDate,
        endDate: calendarDate.describe('YYYY-MM-DD, inclusive'),
        value: indexValue,
      }),
    )
    .describe('In date order, with no gaps'),
  marketForecast: z
    .object({ id: z.string() })
    .describe('What the market expects after them, for get_index_forecast'),
});
