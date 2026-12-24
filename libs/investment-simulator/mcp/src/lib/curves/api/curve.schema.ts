import {
  calendarDate,
  fraction,
  roundedFraction,
} from '@investflow/shared-mcp';
import { z } from 'zod';

export const economicIndex = z.enum(['CDI', 'SELIC', 'IPCA']);

export const indexValue = fraction.describe(
  'Decimal fraction, never a percentage. CDI and SELIC: rate per year, "0.105" is ' +
    '10.5% a year. IPCA: change in each month, "0.004" is 0.4% a month',
);

export const curveInterval = z.object({
  startDate: calendarDate,
  endDate: calendarDate.describe('YYYY-MM-DD, inclusive'),
  value: indexValue,
});

const curveDetails = z.object({
  id: z.string(),
  index: economicIndex,
  name: z.string(),
  description: z.string().nullable(),
  origin: z
    .enum(['SYSTEM', 'OWN'])
    .describe('SYSTEM curves are visible to everybody and read-only'),
  followsMarket: z
    .boolean()
    .describe(
      'The published values of the index, then what the market expects',
    ),
  revision: z.int(),
});

export const curve = curveDetails.extend({
  coverage: z
    .object({ startDate: calendarDate, endDate: calendarDate })
    .describe('Dates with published values or values entered by the user'),
  forecast: z
    .object({ surveyDate: calendarDate, endDate: calendarDate })
    .nullable()
    .describe('What the market expects after the coverage'),
});

export const curveWithIntervals = curveDetails.extend({
  intervals: z
    .array(curveInterval)
    .describe('Published, or entered by the user, in date order'),
  forecast: z
    .object({ surveyDate: calendarDate, intervals: z.array(curveInterval) })
    .nullable()
    .describe('What the market expects after the intervals'),
  heldValue: z
    .object({ value: fraction, annualEquivalent: roundedFraction })
    .describe('The value of every later date'),
});
