import { PendingWorkWaiter, type PendingWork } from '@investflow/shared-mcp';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { SimulationApi } from '../api/simulation-api';
import { simulation, type Simulation } from '../api/simulation.schema';
import {
  isCalculationPending,
  outdatedResultWarning,
  resultBasisNotes,
} from './simulation-calculation';

export const calculatedSimulation = simulation.extend({
  warning: z
    .string()
    .nullable()
    .describe('Why the result shown is not current; tell the user'),
  notes: z
    .array(z.string())
    .describe('What a current result rests on; tell the user'),
});

type CalculatedSimulation = z.output<typeof calculatedSimulation>;

/** Reads a simulation once its calculation is done, for every tool that shows one. */
@Injectable()
export class SimulationResultReader {
  constructor(
    private readonly simulations: SimulationApi,
    private readonly pendingWork: PendingWorkWaiter,
  ) {}

  read(simulationId: string) {
    return this.pendingWork.answer(this.calculationOf(simulationId));
  }

  readAfterSaving(simulationId: string) {
    return this.pendingWork.answerAfterSaving(this.calculationOf(simulationId));
  }

  private calculationOf(
    simulationId: string,
  ): PendingWork<Simulation, CalculatedSimulation> {
    return {
      reference: { simulationId },
      readLaterWith: 'get_simulation',
      read: () => this.simulations.get(simulationId),
      isPending: isCalculationPending,
      toOutcome: (current) => ({
        warning: outdatedResultWarning(current),
        notes: resultBasisNotes(current),
        ...current,
      }),
    };
  }
}
