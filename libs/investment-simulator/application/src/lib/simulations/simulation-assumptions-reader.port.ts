import { SimulationAssumptions } from '@investflow/investment-simulator-domain';
import { AppError, Result } from '@investflow/shared-domain';

// What calculating an owner's live simulations on their current terms takes for
// granted.
export abstract class SimulationAssumptionsReader {
  // Keyed by id; another owner's, a deleted, or an unknown simulation is left
  // out.
  abstract findOwned(
    ownerId: string,
    simulationIds: readonly string[],
  ): Promise<Result<ReadonlyMap<string, SimulationAssumptions>, AppError>>;
}
