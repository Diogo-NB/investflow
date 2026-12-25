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

export const forecastSurvey = z
  .object({ date: calendarDate, endDate: calendarDate })
  .describe(
    'The Banco Central Focus survey it came from, and the last date surveyed',
  );

export const heldValue = z
  .object({ value: fraction, annualEquivalent: roundedFraction })
  .describe('The value of every later date, and what it amounts to in a year');

const curveDetails = z.object({
  id: z.string(),
  index: economicIndex,
  name: z.string(),
  description: z.string().nullable(),
  origin: z
    .enum(['SYSTEM', 'OWN'])
    .describe('SYSTEM curves are visible to everybody and read-only'),
  marketForecast: z
    .object({ id: z.string(), survey: forecastSurvey.nullable() })
    .nullable()
    .describe(
      'Only on the curve with the published values of its index: the forecast that ' +
        'continues them',
    ),
  revision: z.int(),
});

export const curve = curveDetails.extend({
  coverage: z
    .object({ startDate: calendarDate, endDate: calendarDate })
    .describe('Dates with published values or values entered by the user'),
});

export const curveWithIntervals = curveDetails.extend({
  intervals: z
    .array(curveInterval)
    .describe('Published, or entered by the user, in date order'),
  heldValue: heldValue
    .nullable()
    .describe('Null on published values, which a forecast continues'),
});
