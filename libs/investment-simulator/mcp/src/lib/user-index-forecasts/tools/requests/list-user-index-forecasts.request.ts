import { ToolRequest } from '@investflow/shared-mcp';
import { economicIndex } from '../../../curves/api/curve.schema';

export class ListUserIndexForecastsRequest extends ToolRequest({
  index: economicIndex
    .optional()
    .describe('Only forecasts of the index the offer pays'),
}) {}
