import { Injectable } from '@nestjs/common';
import { Clock, CommandHandler } from '@investflow/shared-application';
import { AppError, Result } from '@investflow/shared-domain';
import { IndexHistoryRepository } from '../index-history.repository';
import { ApplyPublishedIndexValuesCommand } from './apply-published-index-values.command';

@Injectable()
export class ApplyPublishedIndexValuesUseCase
  implements CommandHandler<ApplyPublishedIndexValuesCommand, void>
{
  constructor(
    private readonly historyRepository: IndexHistoryRepository,
    private readonly clock: Clock,
  ) {}

  async execute(
    command: ApplyPublishedIndexValuesCommand,
  ): Promise<Result<void, AppError>> {
    const found = await this.historyRepository.findByIndex(command.index);
    if (found.isErr()) return found;

    const applied = found.value.applyPublishedValues(
      command.values,
      this.clock.now(),
    );
    if (applied.isErr()) return applied;
    return this.historyRepository.save(found.value);
  }
}
