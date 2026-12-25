import { ToolRequest } from '@investflow/shared-mcp';
import { economicIndex } from '../../../index-histories/api/index-history.schema';

export class ListIndexForecastsRequest extends ToolRequest({
  index: economicIndex
    .optional()
    .describe('Only forecasts of the index the offer pays'),
}) {}
