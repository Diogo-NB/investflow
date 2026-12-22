import { ToolRequest } from '@investflow/shared-mcp';
import { z } from 'zod';

export class CurveIdRequest extends ToolRequest({
  curveId: z
    .uuid()
    .describe('From list_curves; only curves with origin OWN can be deleted'),
}) {}
