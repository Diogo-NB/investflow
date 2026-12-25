import { UtcInstant } from '@investflow/shared-domain';
import { InvestmentSimulatorEvent } from '../investment-simulator.event';

// The curve took values published after its last one.
export class CurvePublishedValuesApplied extends InvestmentSimulatorEvent {
  readonly eventType = 'CurvePublishedValuesApplied';
  readonly aggregateType = 'Curve';

  constructor(curveId: string, occurredAt: UtcInstant) {
    super(curveId, occurredAt);
  }
}
