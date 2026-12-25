import { Injectable } from '@nestjs/common';
import { Clock, CommandHandler } from '@investflow/shared-application';
import { AppError, Result } from '@investflow/shared-domain';
import { IndexForecastRepository } from '../index-forecast.repository';
import { EditIndexForecastCommand } from './edit-index-forecast.command';

@Injectable()
export class EditIndexForecastUseCase
  implements CommandHandler<EditIndexForecastCommand, void>
{
  constructor(
    private readonly forecasts: IndexForecastRepository,
    private readonly clock: Clock,
  ) {}

  async execute(
    command: EditIndexForecastCommand,
  ): Promise<Result<void, AppError>> {
    const found = await this.forecasts.findOwned(
      command.forecastId,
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
