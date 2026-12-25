import { Injectable } from '@nestjs/common';
import { Clock, CommandHandler } from '@investflow/shared-application';
import { AppError, Result } from '@investflow/shared-domain';
import { IndexHistoryRepository } from '../../index-histories/index-history.repository';
import { IndexForecastNotFoundError } from '../index-forecast-not-found.error';
import { IndexForecastRepository } from '../index-forecast.repository';
import { CheckForecastAgainstPublicationCommand } from './check-forecast-against-publication.command';

// Runs for a queued check. A forecast deleted meanwhile has no simulation to
// recalculate, so the message is acknowledged; any returned error is retried by
// the queue, such as the conflict with an edit saved at the same time.
@Injectable()
export class CheckForecastAgainstPublicationUseCase
  implements CommandHandler<CheckForecastAgainstPublicationCommand, void>
{
  constructor(
    private readonly forecastRepository: IndexForecastRepository,
    private readonly historyRepository: IndexHistoryRepository,
    private readonly clock: Clock,
  ) {}

  async execute(
    command: CheckForecastAgainstPublicationCommand,
  ): Promise<Result<void, AppError>> {
    const found = await this.forecastRepository.findById(command.forecastId);
    if (found.isErr()) {
      return found.error instanceof IndexForecastNotFoundError
        ? Result.ok(undefined)
        : found;
    }
    const forecast = found.value;
    const published = await this.historyRepository.findByIndex(forecast.index);
    if (published.isErr()) return published;

    return this.forecastRepository.save(
      forecast.applyPublishedValues(published.value, this.clock.now()),
    );
  }
}
