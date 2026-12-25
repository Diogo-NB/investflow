import { Injectable } from '@nestjs/common';
import { IndexForecastPublicationCheckRequested } from '@investflow/investment-simulator-domain';
import { Clock, CommandHandler } from '@investflow/shared-application';
import {
  AppError,
  DomainEventRecorder,
  Result,
} from '@investflow/shared-domain';
import { IndexHistoryRepository } from '../../index-histories/index-history.repository';
import { IndexForecastRepository } from '../index-forecast.repository';
import { RequestForecastPublicationChecksCommand } from './request-forecast-publication-checks.command';

// Runs when an index took published values. Requests one check per forecast
// in use, as RecalculateForecastSimulationsUseCase does for simulations: each
// forecast says for itself whether it expected them. Returns how many it
// requested.
@Injectable()
export class RequestForecastPublicationChecksUseCase
  implements CommandHandler<RequestForecastPublicationChecksCommand, number>
{
  constructor(
    private readonly historyRepository: IndexHistoryRepository,
    private readonly forecastRepository: IndexForecastRepository,
    private readonly events: DomainEventRecorder,
    private readonly clock: Clock,
  ) {}

  async execute(
    command: RequestForecastPublicationChecksCommand,
  ): Promise<Result<number, AppError>> {
    const history = await this.historyRepository.findById(
      command.indexHistoryId,
    );
    if (history.isErr()) return history;
    const ids = await this.forecastRepository.findIdsInUseByIndex(
      history.value.index,
    );
    if (ids.isErr()) return ids;

    const now = this.clock.now();
    this.events.record(
      ...ids.value.map(
        (id) => new IndexForecastPublicationCheckRequested(id, now),
      ),
    );
    return Result.ok(ids.value.length);
  }
}
