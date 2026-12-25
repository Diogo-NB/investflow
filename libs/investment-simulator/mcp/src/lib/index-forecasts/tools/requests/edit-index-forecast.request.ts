import { ToolRequest } from '@investflow/shared-mcp';
import { z } from 'zod';
import { forecastStep } from '../../api/index-forecast.schema';

export class EditIndexForecastRequest extends ToolRequest({
  forecastId: z.uuid().describe('From list_index_forecasts'),
  revision: z.int().min(1).describe('As last read with get_index_forecast'),
  name: z.string().min(1).max(100).optional().describe('Omit to keep it'),
  steps: z
    .array(forecastStep.strict())
    .min(1)
    .max(120)
    .optional()
    .describe('Replaces all of them: send also the ones that do not change'),
}) {}
