import { ToolRequest } from '@investflow/shared-mcp';
import { z } from 'zod';

export class UserIndexForecastIdRequest extends ToolRequest({
  userForecastId: z
    .uuid()
    .describe('From list_user_index_forecasts or create_user_index_forecast'),
}) {}
