import { calendarDate } from '@investflow/shared-mcp';
import { z } from 'zod';
import { economicIndex, indexValue } from '../../curves/api/curve.schema';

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
  revision: z.int(),
};

export const userIndexForecastListItem = z.object({
  ...forecastIdentity,
  stepCount: z.int(),
  lastStep: forecastStep.describe('Its value holds for every later date'),
});

// Without the published history the API also answers: list_index_values has it,
// and it can be years of values.
export const userIndexForecast = z.object({
  ...forecastIdentity,
  steps: z.array(forecastStep).describe('As the user expects, in date order'),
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
        endDate: calendarDate.nullable().describe('Null: every later date'),
        value: indexValue,
      }),
    ),
  }),
});

export type UserIndexForecast = z.output<typeof userIndexForecast>;
