import { ToolRequest } from '@investflow/shared-mcp';
import { economicIndex } from '../../../curves/api/curve.schema';

export class ListIndexForecastsRequest extends ToolRequest({
  index: economicIndex
    .optional()
    .describe('Only forecasts of the index the offer pays'),
}) {}
