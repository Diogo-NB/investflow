import { ToolRequest } from '@investflow/shared-mcp';
import { z } from 'zod';
import { curveInterval, economicIndex } from '../../api/curve.schema';

export class CreateCurveRequest extends ToolRequest({
  index: economicIndex.describe('Cannot be changed later'),
  name: z.string().min(1).max(100),
  description: z
    .string()
    .max(500)
    .optional()
    .describe('The assumption behind the values'),
  intervals: z.array(curveInterval).min(1),
}) {}
