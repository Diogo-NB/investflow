import { ToolRequest } from '@investflow/shared-mcp';
import { z } from 'zod';

export class SimulationIdRequest extends ToolRequest({
  simulationId: z.uuid().describe('From list_simulations'),
}) {}
