import { Injectable } from '@nestjs/common';
import { Clock, CommandHandler } from '@investflow/shared-application';
import { AppError, Result } from '@investflow/shared-domain';
import { SimulationRepository } from '../../simulations/simulation.repository';
import { UserIndexForecastInUseError } from '../user-index-forecast-in-use.error';
import { UserIndexForecastRepository } from '../user-index-forecast.repository';
import { DeleteUserIndexForecastCommand } from './delete-user-index-forecast.command';

// A simulation saved on the forecast at the same instant may be missed. Its
// calculation then finds the forecast deleted and asks for another one, so no
// lock guards it.
@Injectable()
export class DeleteUserIndexForecastUseCase
  implements CommandHandler<DeleteUserIndexForecastCommand, void>
{
  constructor(
    private readonly forecastRepository: UserIndexForecastRepository,
    private readonly simulationRepository: SimulationRepository,
    private readonly clock: Clock,
  ) {}

  async execute(
    command: DeleteUserIndexForecastCommand,
  ): Promise<Result<void, AppError>> {
    const forecast = await this.forecastRepository.findOwned(
      command.userForecastId,
      command.ownerId,
    );
    if (forecast.isErr()) return forecast;
    const simulationIds = await this.simulationRepository.findIdsByUserForecast(
      command.userForecastId,
    );
    if (simulationIds.isErr()) return simulationIds;
    if (simulationIds.value.length > 0) {
      return Result.err(
        new UserIndexForecastInUseError(simulationIds.value.length),
      );
    }
    return this.forecastRepository.save(
      forecast.value.delete(this.clock.now()),
    );
  }
}
