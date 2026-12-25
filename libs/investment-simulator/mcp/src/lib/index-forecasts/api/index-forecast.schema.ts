import {
  calendarDate,
  fraction,
  roundedFraction,
} from '@investflow/shared-mcp';
import { z } from 'zod';
import {
  economicIndex,
  indexValue,
} from '../../index-histories/api/index-history.schema';

const forecastSurvey = z
  .object({ date: calendarDate, endDate: calendarDate })
  .describe(
    'The Banco Central Focus survey it came from, and the last date surveyed',
  );

const heldValue = z
  .object({ value: fraction, annualEquivalent: roundedFraction })
  .describe('The value of every later date, and what it amounts to in a year');

export const forecastStep = z.object({
  startDate: calendarDate.describe(
    'YYYY-MM-DD, the first day with this value; for IPCA, the first day of the month',
  ),
  value: indexValue,
});

const forecastIdentity = {
  id: z.string(),
  index: economicIndex,
  name: z.string(),
  origin: z
    .enum(['SYSTEM', 'OWN'])
    .describe("SYSTEM: what the market expects, read-only; OWN: the user's"),
  survey: forecastSurvey
    .nullable()
    .describe("Null on the user's, and before the first survey"),
  revision: z.int(),
};

export const indexForecastListItem = z.object({
  ...forecastIdentity,
  stepCount: z.int(),
  lastStep: forecastStep
    .nullable()
    .describe('Its value holds for every later date'),
});

// Without the published history the API also answers: list_index_values has it,
// and it can be years of values.
export const indexForecast = z.object({
  ...forecastIdentity,
  steps: z.array(forecastStep).describe('The values expected, in date order'),
  valuesUsed: z.object({
    publishedThrough: calendarDate.describe(
      'Up to this date, published values are used instead of the steps',
    ),
    repeated: z
      .object({
        startDate: calendarDate,
        endDate: calendarDate,
        value: indexValue,
      })
      .nullable()
      .describe('The last published value, held until the first step'),
    expected: z.array(
      z.object({
        startDate: calendarDate,
        endDate: calendarDate
          .nullable()
          .describe(
            "The last one ends with the market's survey; null: every later date",
          ),
        value: indexValue,
      }),
    ),
  }),
  heldValue,
});

export type IndexForecast = z.output<typeof indexForecast>;
