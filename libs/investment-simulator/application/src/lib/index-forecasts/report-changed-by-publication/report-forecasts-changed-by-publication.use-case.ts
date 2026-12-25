import { Injectable } from '@nestjs/common';
import {
  IndexForecastValuesChanged,
  IndexValuePublication,
} from '@investflow/investment-simulator-domain';
import { Clock, CommandHandler } from '@investflow/shared-application';
import {
  AppError,
  DomainEventRecorder,
  Result,
} from '@investflow/shared-domain';
import { CurveRepository } from '../../curves/curve.repository';
import { IndexForecastRepository } from '../index-forecast.repository';
import { ReportForecastsChangedByPublicationCommand } from './report-forecasts-changed-by-publication.command';

// Runs when values of an index were published. A forecast keeps its steps, so
// this says which ones are read differently now, for their simulations to be
// calculated again. On a day that went as expected there are none. Returns how
// many changed.
@Injectable()
export class ReportForecastsChangedByPublicationUseCase
  implements CommandHandler<ReportForecastsChangedByPublicationCommand, number>
{
  constructor(
    private readonly curveRepository: CurveRepository,
    private readonly forecastRepository: IndexForecastRepository,
    private readonly events: DomainEventRecorder,
    private readonly clock: Clock,
  ) {}

  async execute(
    command: ReportForecastsChangedByPublicationCommand,
  ): Promise<Result<number, AppError>> {
    const curve = await this.curveRepository.findById(command.curveId);
    if (curve.isErr()) return curve;
    const publication = IndexValuePublication.of(
      curve.value,
      command.previousPublishedThrough,
    );

    const inUse = await this.forecastRepository.findInUseByIndex(
      publication.index,
    );
    if (inUse.isErr()) return inUse;

    const changed = inUse.value.filter((forecast) =>
      publication.changesValuesOn(forecast),
    );
    const now = this.clock.now();
    this.events.record(
      ...changed.map(({ id }) => new IndexForecastValuesChanged(id, now)),
    );
    return Result.ok(changed.length);
  }
}
