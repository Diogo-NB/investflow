import { ToolRequest } from '@investflow/shared-mcp';
import { economicIndex } from '../../api/curve.schema';

export class ListCurvesRequest extends ToolRequest({
  index: economicIndex
    .optional()
    .describe('Only curves of the index the offer pays'),
}) {}
