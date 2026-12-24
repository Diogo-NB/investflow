import { UtcInstant } from '@investflow/shared-domain';
import { InvestmentSimulatorEvent } from '../investment-simulator.event';

export class UserIndexForecastStepsChanged extends InvestmentSimulatorEvent {
  readonly eventType = 'UserIndexForecastStepsChanged';
  readonly aggregateType = 'UserIndexForecast';

  constructor(userForecastId: string, occurredAt: UtcInstant) {
    super(userForecastId, occurredAt);
  }
}
