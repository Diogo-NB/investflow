import { ToolRequest } from '@investflow/shared-mcp';
import { economicIndex } from '../../api/index-history.schema';

export class EconomicIndexRequest extends ToolRequest({
  index: economicIndex,
}) {}
