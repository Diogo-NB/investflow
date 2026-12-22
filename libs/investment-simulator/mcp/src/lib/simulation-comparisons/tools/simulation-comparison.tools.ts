import {
  InvestFlowTool,
  PendingWorkWaiter,
  pendingWorkAnswer,
} from '@investflow/shared-mcp';
import { Injectable } from '@nestjs/common';
import { isCalculationPending } from '../../simulations/calculation/simulation-calculation';
import {
  simulationComparison,
  SimulationComparisonApi,
} from '../api/simulation-comparison-api';
import { SimulationComparisonRequest } from './requests/simulation-comparison.request';

@Injectable()
export class SimulationComparisonTools {
  constructor(
    private readonly comparisons: SimulationComparisonApi,
    private readonly pendingWork: PendingWorkWaiter,
  ) {}

  @InvestFlowTool({
    name: 'compare_simulations',
    title: 'Comparar simulações',
    description:
      'Compares 2 to 6 saved simulations and ranks them by net annual return, which is fair ' +
      'across different terms and amounts.',
    effect: 'read',
    output: pendingWorkAnswer(simulationComparison),
  })
  compare({ simulationIds }: SimulationComparisonRequest) {
    return this.pendingWork.answer({
      reference: {},
      readLaterWith: 'compare_simulations',
      read: () => this.comparisons.compare(simulationIds),
      isPending: ({ simulations }) => simulations.some(isCalculationPending),
      toOutcome: (comparison) => comparison,
    });
  }
}
