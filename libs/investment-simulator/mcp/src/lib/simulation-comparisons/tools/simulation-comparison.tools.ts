import {
  InvestFlowTool,
  PendingWorkWaiter,
  pendingWorkAnswer,
} from '@investflow/shared-mcp';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { isCalculationPending } from '../../simulations/calculation/simulation-calculation';
import {
  simulationComparison,
  SimulationComparisonApi,
  type SimulationComparison,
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
      'Compares 2 to 6 saved simulations, including ones just created, and ranks them by net ' +
      'annual return. Use it whenever the user asks which investment is better or pays more, ' +
      'instead of comparing their results yourself: a longer term or a larger amount ends ' +
      'with more money even at a worse rate. standing holds the position of each and how far ' +
      'it is from the first. Tell the user what its warnings say.',
    effect: 'read',
    output: pendingWorkAnswer(
      simulationComparison.extend({ warnings: z.array(z.string()) }),
    ),
  })
  compare({ simulationIds }: SimulationComparisonRequest) {
    return this.pendingWork.answer({
      reference: {},
      readLaterWith: 'compare_simulations',
      read: () => this.comparisons.compare(simulationIds),
      isPending: ({ simulations }) => simulations.some(isCalculationPending),
      toOutcome: (comparison) => ({
        warnings: comparisonWarnings(comparison),
        ...comparison,
      }),
    });
  }
}

// In the answer because assistants may not be shown the output schema.
function comparisonWarnings({
  isSettled,
  areAmountsComparable,
  simulations,
}: SimulationComparison): string[] {
  const warnings: string[] = [];
  if (!isSettled) {
    warnings.push(
      'The ranking is provisional: the result of at least one simulation is missing or outdated.',
    );
  }
  if (!areAmountsComparable) {
    warnings.push(
      'The simulations differ in amount or dates: compare their annual returns, not their ' +
        'balances or earnings.',
    );
  }
  // An outdated result may come from other terms than the curve or forecast shown.
  const current = simulations.filter((simulation) => simulation.isSettled);
  const onForecast = current.filter(({ forecast }) => forecast?.usedFrom);
  const onMarketForecast = onForecast.filter(
    ({ forecast }) => forecast?.origin === 'SYSTEM',
  );
  const onOwnForecast = onForecast.filter(
    ({ forecast }) => forecast?.origin === 'OWN',
  );
  const onHeldValue = current.filter(
    ({ curve, forecast }) =>
      !forecast?.usedFrom && (forecast ?? curve)?.heldFrom,
  );
  if (onForecast.length > 0) {
    const names = new Set(
      onOwnForecast.map(({ forecast }) => `"${forecast?.name}"`),
    );
    const assumptions = [
      onMarketForecast.length > 0 &&
        `${onMarketForecast.length} follow what the market expects after the last published ` +
          'value (forecast.origin SYSTEM)',
      onOwnForecast.length > 0 &&
        `${onOwnForecast.length} follow the user's own forecast after it ` +
          `(${[...names].join(', ')})`,
      onHeldValue.length > 0 &&
        `${onHeldValue.length} assume the last value they have holds (heldFrom)`,
    ].filter((assumption) => assumption !== false);
    warnings.push(
      `Among the current results, ${assumptions.join(', and ')}: the order can change ` +
        'if these assumptions do not come true.',
    );
  }
  return warnings;
}
