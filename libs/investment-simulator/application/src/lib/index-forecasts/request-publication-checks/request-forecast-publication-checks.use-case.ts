import { Injectable } from '@nestjs/common';
import { IndexForecastPublicationCheckRequested } from '@investflow/investment-simulator-domain';
import { Clock, CommandHandler } from '@investflow/shared-application';
import {
  AppError,
  DomainEventRecorder,
  Result,
} from '@investflow/shared-domain';
import { CurveRepository } from '../../curves/curve.repository';
import { IndexForecastRepository } from '../index-forecast.repository';
import { RequestForecastPublicationChecksCommand } from './request-forecast-publication-checks.command';

// Runs when a system curve took published values. Requests one check per forecast
// in use, as RecalculateForecastSimulationsUseCase does for simulations: each
// forecast says for itself whether it expected them. Returns how many it
// requested.
@Injectable()
export class RequestForecastPublicationChecksUseCase
  implements CommandHandler<RequestForecastPublicationChecksCommand, number>
{
  constructor(
    private readonly curveRepository: CurveRepository,
    private readonly forecastRepository: IndexForecastRepository,
    private readonly events: DomainEventRecorder,
    private readonly clock: Clock,
  ) {}

  async execute(
    command: RequestForecastPublicationChecksCommand,
  ): Promise<Result<number, AppError>> {
    const curve = await this.curveRepository.findById(command.curveId);
    if (curve.isErr()) return curve;
    const ids = await this.forecastRepository.findIdsInUseByIndex(
      curve.value.index,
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
