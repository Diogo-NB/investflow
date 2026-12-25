import { ToolRequest } from '@investflow/shared-mcp';
import { z } from 'zod';

export class IndexForecastIdRequest extends ToolRequest({
  forecastId: z
    .uuid()
    .describe('From list_index_forecasts or create_index_forecast'),
}) {}
