import { Injectable } from '@nestjs/common';
import { Clock, CommandHandler } from '@investflow/shared-application';
import { AppError, Result } from '@investflow/shared-domain';
import { SimulationRepository } from '../../simulations/simulation.repository';
import { IndexForecastNotFoundError } from '../index-forecast-not-found.error';
import { IndexForecastRepository } from '../index-forecast.repository';
import { DeleteIndexForecastCommand } from './delete-index-forecast.command';

// A simulation saved on the forecast at the same instant may be missed. Its
// calculation then finds the forecast deleted and asks for another one, so no
// lock guards it.
@Injectable()
export class DeleteIndexForecastUseCase
  implements CommandHandler<DeleteIndexForecastCommand, void>
{
  constructor(
    private readonly forecastRepository: IndexForecastRepository,
    private readonly simulationRepository: SimulationRepository,
    private readonly clock: Clock,
  ) {}

  async execute(
    command: DeleteIndexForecastCommand,
  ): Promise<Result<void, AppError>> {
    const found = await this.forecastRepository.findById(command.forecastId);
    if (found.isErr()) return found;
    const forecast = found.value;
    if (!forecast.isVisibleTo(command.ownerId)) {
      return Result.err(new IndexForecastNotFoundError(forecast.id));
    }
    const simulationIds = await this.simulationRepository.findIdsByForecast(
      command.forecastId,
    );
    if (simulationIds.isErr()) return simulationIds;

    const deleted = forecast.delete({
      actorId: command.ownerId,
      simulationCount: simulationIds.value.length,
      occurredAt: this.clock.now(),
    });
    if (deleted.isErr()) return deleted;
    return this.forecastRepository.save(deleted.value);
  }
}
