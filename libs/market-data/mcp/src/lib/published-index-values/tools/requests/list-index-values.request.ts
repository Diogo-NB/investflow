import { calendarDate, pageRequest, ToolRequest } from '@investflow/shared-mcp';
import { publishedIndex } from '../../api/published-index-values-api';

export class ListIndexValuesRequest extends ToolRequest({
  index: publishedIndex,
  startDate: calendarDate.describe('First day, YYYY-MM-DD'),
  endDate: calendarDate.describe(
    'Last day, YYYY-MM-DD. Repeat startDate for the value of a single day',
  ),
  ...pageRequest,
}) {}
