import { Injectable } from '@nestjs/common';
import { SimulationCalculationRequested } from '@investflow/investment-simulator-domain';
import { Clock, CommandHandler } from '@investflow/shared-application';
import {
  AppError,
  DomainEventRecorder,
  Result,
} from '@investflow/shared-domain';
import { SimulationRepository } from '../simulation.repository';
import { RecalculateForecastSimulationsCommand } from './recalculate-forecast-simulations.command';

// Runs when the values read on a forecast changed, whatever changed them.
// Requests one calculation per simulation on it, as
// RecalculateCurveSimulationsUseCase does for a curve.
// Returns how many calculations it requested.
@Injectable()
export class RecalculateForecastSimulationsUseCase
  implements CommandHandler<RecalculateForecastSimulationsCommand, number>
{
  constructor(
    private readonly simulationRepository: SimulationRepository,
    private readonly events: DomainEventRecorder,
    private readonly clock: Clock,
  ) {}

  async execute(
    command: RecalculateForecastSimulationsCommand,
  ): Promise<Result<number, AppError>> {
    const ids = await this.simulationRepository.findIdsByForecast(
      command.forecastId,
    );
    if (ids.isErr()) return ids;
    const now = this.clock.now();
    this.events.record(
      ...ids.value.map((id) => new SimulationCalculationRequested(id, now)),
    );
    return Result.ok(ids.value.length);
  }
}
