import { amount, fraction, InvestFlowApi } from '@investflow/shared-mcp';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { simulation } from '../../simulations/api/simulation.schema';

export const simulationComparison = z.object({
  isSettled: z
    .boolean()
    .describe(
      'The ranking is final; otherwise tell the user it is provisional',
    ),
  areAmountsComparable: z
    .boolean()
    .describe('Whether net balances can be compared directly'),
  simulations: z.array(
    simulation.extend({
      standing: z
        .object({
          position: z.int(),
          isLeader: z.boolean(),
          netAnnualReturnGap: fraction,
          netBalanceGap: amount.nullable(),
        })
        .nullable()
        .describe('By net annual return; null without a result'),
    }),
  ),
});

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
