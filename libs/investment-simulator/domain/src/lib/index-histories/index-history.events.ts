import { UtcInstant } from '@investflow/shared-domain';
import { InvestmentSimulatorEvent } from '../investment-simulator.event';

// The history took values published after its last one.
export class PublishedIndexValuesApplied extends InvestmentSimulatorEvent {
  readonly eventType = 'PublishedIndexValuesApplied';
  readonly aggregateType = 'IndexHistory';

  constructor(indexHistoryId: string, occurredAt: UtcInstant) {
    super(indexHistoryId, occurredAt);
  }
}
