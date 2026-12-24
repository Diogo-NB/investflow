import { Injectable } from '@nestjs/common';
import { SimulationCalculationRequested } from '@investflow/investment-simulator-domain';
import { Clock, CommandHandler } from '@investflow/shared-application';
import {
  AppError,
  DomainEventRecorder,
  Result,
} from '@investflow/shared-domain';
import { SimulationRepository } from '../simulation.repository';
import { RecalculateUserForecastSimulationsCommand } from './recalculate-user-forecast-simulations.command';

// Runs when a user changed what a forecast expects. Requests one calculation
// per simulation on it, as RecalculateCurveSimulationsUseCase does for a curve.
// Returns how many calculations it requested.
@Injectable()
export class RecalculateUserForecastSimulationsUseCase
  implements CommandHandler<RecalculateUserForecastSimulationsCommand, number>
{
  constructor(
    private readonly simulationRepository: SimulationRepository,
    private readonly events: DomainEventRecorder,
    private readonly clock: Clock,
  ) {}

  async execute(
    command: RecalculateUserForecastSimulationsCommand,
  ): Promise<Result<number, AppError>> {
    const ids = await this.simulationRepository.findIdsByUserForecast(
      command.userForecastId,
    );
    if (ids.isErr()) return ids;
    const now = this.clock.now();
    this.events.record(
      ...ids.value.map((id) => new SimulationCalculationRequested(id, now)),
    );
    return Result.ok(ids.value.length);
  }
}
