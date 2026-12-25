import { Injectable } from '@nestjs/common';
import {
  ESimulationCalculationStatus,
  SimulationCalculationService,
  SimulationCalculationStaleError,
} from '@investflow/investment-simulator-domain';
import { Clock, CommandHandler } from '@investflow/shared-application';
import { AppError, NotFoundError, Result } from '@investflow/shared-domain';
import { SimulationCalculationPremisesLoader } from '../shared/simulation-calculation-premises-loader.service';
import { SimulationNotFoundError } from '../simulation-not-found.error';
import { SimulationRepository } from '../simulation.repository';
import { FailSimulationCalculationCommand } from './fail-simulation-calculation.command';

// Runs once the queue gave up on a calculation. A failure already recorded
// stands, and so does an outcome recorded for the current premises: a newer
// request may have succeeded while this one was retried. Anything else waits
// for an outcome that will not come, also a result made stale by a change to
// one of its premises.
@Injectable()
export class FailSimulationCalculationUseCase
  implements CommandHandler<FailSimulationCalculationCommand, void>
{
  constructor(
    private readonly simulationRepository: SimulationRepository,
    private readonly premisesLoader: SimulationCalculationPremisesLoader,
    private readonly clock: Clock,
  ) {}

  async execute(
    command: FailSimulationCalculationCommand,
  ): Promise<Result<void, AppError>> {
    const found = await this.simulationRepository.findById(
      command.simulationId,
    );
    if (found.isErr()) {
      return found.error instanceof SimulationNotFoundError
        ? Result.ok(undefined)
        : found;
    }
    const simulation = found.value;
    if (simulation.calculation.status === ESimulationCalculationStatus.FAILED) {
      return Result.ok(undefined);
    }

    const premises = await this.premisesLoader.load(simulation);
    if (premises.isErr() && !(premises.error instanceof NotFoundError)) {
      return premises;
    }
    if (
      SimulationCalculationService.isCurrent(simulation, premises.valueOrNull)
    ) {
      return Result.ok(undefined);
    }

    const saved = await this.simulationRepository.save(
      simulation.markCalculationFailed(this.clock.now()),
    );
    return saved.isErr() &&
      saved.error instanceof SimulationCalculationStaleError
      ? Result.ok(undefined)
      : saved;
  }
}
