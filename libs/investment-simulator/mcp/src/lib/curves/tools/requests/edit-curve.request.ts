import { ToolRequest } from '@investflow/shared-mcp';
import { z } from 'zod';
import { curveInterval } from '../../api/curve.schema';

export class EditCurveRequest extends ToolRequest({
  curveId: z.uuid().describe('From list_curves, with origin OWN'),
  revision: z.int().min(1).describe('As last read with get_curve'),
  name: z.string().min(1).max(100).optional().describe('Omit to keep it'),
  description: z.string().max(500).nullish().describe('Null clears it'),
  intervals: z
    .array(curveInterval.strict())
    .min(1)
    .optional()
    .describe('Replaces all of them: send also the ones that do not change'),
}) {}
