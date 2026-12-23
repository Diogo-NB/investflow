import { Injectable } from '@nestjs/common';
import { Clock, CommandHandler } from '@investflow/shared-application';
import { AppError, Result } from '@investflow/shared-domain';
import { CurveRepository } from '../curve.repository';
import { PUBLISHED_CURVE_NAMES } from '../shared/published-curve-names';
import { ApplyPublishedIndexValuesCommand } from './apply-published-index-values.command';

@Injectable()
export class ApplyPublishedIndexValuesUseCase
  implements CommandHandler<ApplyPublishedIndexValuesCommand, void>
{
  constructor(
    private readonly curveRepository: CurveRepository,
    private readonly clock: Clock,
  ) {}

  async execute(
    command: ApplyPublishedIndexValuesCommand,
  ): Promise<Result<void, AppError>> {
    const found = await this.curveRepository.findSystemCurve(
      command.index,
      PUBLISHED_CURVE_NAMES[command.index],
    );
    if (found.isErr()) return found;

    const applied = found.value.applyPublishedValues(
      command.values,
      this.clock.now(),
    );
    if (applied.isErr()) return applied;
    return this.curveRepository.save(found.value);
  }
}
