import { CalendarDate, UtcInstant } from '@investflow/shared-domain';
import { InvestmentSimulatorEvent } from '../investment-simulator.event';

export class CurveCreated extends InvestmentSimulatorEvent {
  readonly eventType = 'CurveCreated';
  readonly aggregateType = 'Curve';

  constructor(curveId: string, occurredAt: UtcInstant) {
    super(curveId, occurredAt);
  }
}

export class CurveValuesChanged extends InvestmentSimulatorEvent {
  readonly eventType = 'CurveValuesChanged';
  readonly aggregateType = 'Curve';

  constructor(curveId: string, occurredAt: UtcInstant) {
    super(curveId, occurredAt);
  }
}

// The curve took values published after its last one. Carries where it ended, which nothing says afterwards: the
// titles that matured by then read none of them.
export class CurvePublishedValuesApplied extends InvestmentSimulatorEvent {
  readonly eventType = 'CurvePublishedValuesApplied';
  readonly aggregateType = 'Curve';
  readonly previousPublishedThrough: string;

  constructor(
    curveId: string,
    previousPublishedThrough: CalendarDate,
    occurredAt: UtcInstant,
  ) {
    super(curveId, occurredAt);
    this.previousPublishedThrough = previousPublishedThrough.toIsoString();
  }
}

export class CurveDetailsChanged extends InvestmentSimulatorEvent {
  readonly eventType = 'CurveDetailsChanged';
  readonly aggregateType = 'Curve';

  constructor(curveId: string, occurredAt: UtcInstant) {
    super(curveId, occurredAt);
  }
}

export class CurveDeleted extends InvestmentSimulatorEvent {
  readonly eventType = 'CurveDeleted';
  readonly aggregateType = 'Curve';

  constructor(curveId: string, occurredAt: UtcInstant) {
    super(curveId, occurredAt);
  }
}
