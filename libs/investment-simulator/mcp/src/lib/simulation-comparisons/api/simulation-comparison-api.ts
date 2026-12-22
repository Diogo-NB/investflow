import {
  InvestFlowApi,
  roundedAmount,
  roundedFraction,
} from '@investflow/shared-mcp';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { simulation } from '../../simulations/api/simulation.schema';

export const simulationComparison = z.object({
  isSettled: z.boolean(),
  areAmountsComparable: z.boolean(),
  simulations: z.array(
    simulation.extend({
      standing: z
        .object({
          position: z.int(),
          isLeader: z.boolean(),
          netAnnualReturnGap: roundedFraction,
          netBalanceGap: roundedAmount.nullable(),
        })
        .nullable()
        .describe('By net annual return; null without a result'),
    }),
  ),
});

export type SimulationComparison = z.output<typeof simulationComparison>;

@Injectable()
export class SimulationComparisonApi {
  constructor(private readonly api: InvestFlowApi) {}

  async compare(simulationIds: readonly string[]) {
    return simulationComparison.parse(
      await this.api.get('/investment-simulator/simulation-comparisons', {
        ids: simulationIds.join(','),
      }),
    );
  }
}
