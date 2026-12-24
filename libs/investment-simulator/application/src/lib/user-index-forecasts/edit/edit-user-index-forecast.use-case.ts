import { Injectable } from '@nestjs/common';
import { Clock, CommandHandler } from '@investflow/shared-application';
import { AppError, Result } from '@investflow/shared-domain';
import { UserIndexForecastRepository } from '../user-index-forecast.repository';
import { EditUserIndexForecastCommand } from './edit-user-index-forecast.command';

@Injectable()
export class EditUserIndexForecastUseCase
  implements CommandHandler<EditUserIndexForecastCommand, void>
{
  constructor(
    private readonly forecasts: UserIndexForecastRepository,
    private readonly clock: Clock,
  ) {}

  async execute(
    command: EditUserIndexForecastCommand,
  ): Promise<Result<void, AppError>> {
    const found = await this.forecasts.findOwned(
      command.userForecastId,
      command.ownerId,
    );
    if (found.isErr()) return found;
    const current = found.value.assertRevision(command.revision);
    if (current.isErr()) return current;

    const edited = current.value.edit(
      { name: command.name, steps: command.steps },
      this.clock.now(),
    );
    if (edited.isErr()) return edited;
    return this.forecasts.save(edited.value);
  }
}
