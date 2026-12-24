import { ToolRequest } from '@investflow/shared-mcp';
import { z } from 'zod';
import { forecastStep } from '../../api/user-index-forecast.schema';

export class EditUserIndexForecastRequest extends ToolRequest({
  userForecastId: z.uuid().describe('From list_user_index_forecasts'),
  revision: z
    .int()
    .min(1)
    .describe('As last read with get_user_index_forecast'),
  name: z.string().min(1).max(100).optional(),
  steps: z
    .array(forecastStep)
    .min(1)
    .max(120)
    .optional()
    .describe('Replaces all of them: send also the ones that do not change'),
}) {}
