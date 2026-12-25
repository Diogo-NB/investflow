import { Injectable } from '@nestjs/common';
import { Clock, CommandHandler } from '@investflow/shared-application';
import { AppError, Result } from '@investflow/shared-domain';
import { SimulationRepository } from '../../simulations/simulation.repository';
import { IndexForecastInUseError } from '../index-forecast-in-use.error';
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
    const forecast = await this.forecastRepository.findOwned(
      command.forecastId,
      command.ownerId,
    );
    if (forecast.isErr()) return forecast;
    const simulationIds = await this.simulationRepository.findIdsByForecast(
      command.forecastId,
    );
    if (simulationIds.isErr()) return simulationIds;
    if (simulationIds.value.length > 0) {
      return Result.err(
        new IndexForecastInUseError(simulationIds.value.length),
      );
    }
    return this.forecastRepository.save(
      forecast.value.delete(this.clock.now()),
    );
  }
}
