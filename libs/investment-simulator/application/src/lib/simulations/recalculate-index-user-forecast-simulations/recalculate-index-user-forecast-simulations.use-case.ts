import { Injectable } from '@nestjs/common';
import { SimulationCalculationRequested } from '@investflow/investment-simulator-domain';
import { Clock, CommandHandler } from '@investflow/shared-application';
import {
  AppError,
  DomainEventRecorder,
  Result,
} from '@investflow/shared-domain';
import { CurveRepository } from '../../curves/curve.repository';
import { SimulationRepository } from '../simulation.repository';
import { RecalculateIndexUserForecastSimulationsCommand } from './recalculate-index-user-forecast-simulations.command';

// Runs when values of an index were published. They replace what every user's
// forecast of it expected, so it requests one calculation per simulation on one
// that may read them. Whether a title matured is judged by where the curve
// ended, not by today: the last value of a title is published once it matured.
// Returns how many calculations it requested.
@Injectable()
export class RecalculateIndexUserForecastSimulationsUseCase
  implements
    CommandHandler<RecalculateIndexUserForecastSimulationsCommand, number>
{
  constructor(
    private readonly curveRepository: CurveRepository,
    private readonly simulationRepository: SimulationRepository,
    private readonly events: DomainEventRecorder,
    private readonly clock: Clock,
  ) {}

  async execute(
    command: RecalculateIndexUserForecastSimulationsCommand,
  ): Promise<Result<number, AppError>> {
    const curve = await this.curveRepository.findById(command.curveId);
    if (curve.isErr()) return curve;
    const ids = await this.simulationRepository.findIdsByUserForecastIndex(
      curve.value.index,
      command.previousPublishedThrough,
    );
    if (ids.isErr()) return ids;
    const now = this.clock.now();
    this.events.record(
      ...ids.value.map((id) => new SimulationCalculationRequested(id, now)),
    );
    return Result.ok(ids.value.length);
  }
}
