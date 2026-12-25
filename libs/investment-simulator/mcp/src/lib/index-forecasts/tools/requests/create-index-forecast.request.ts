import { ToolRequest } from '@investflow/shared-mcp';
import { z } from 'zod';
import { economicIndex } from '../../../index-histories/api/index-history.schema';
import { forecastStep } from '../../api/index-forecast.schema';

export class CreateIndexForecastRequest extends ToolRequest({
  index: economicIndex.describe('Cannot be changed later'),
  name: z.string().min(1).max(100).describe('Short, saying what it expects'),
  steps: z
    .array(forecastStep.strict())
    .min(1)
    .max(120)
    .describe(
      'Only the changes: each value holds until the next startDate, and the last one for ' +
        'every later date. No two with the same startDate',
    ),
}) {}
