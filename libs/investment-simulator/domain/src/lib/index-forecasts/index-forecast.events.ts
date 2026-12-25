import { UtcInstant } from '@investflow/shared-domain';
import { InvestmentSimulatorEvent } from '../investment-simulator.event';

export class IndexForecastStepsChanged extends InvestmentSimulatorEvent {
  readonly eventType = 'IndexForecastStepsChanged';
  readonly aggregateType = 'IndexForecast';

  constructor(forecastId: string, occurredAt: UtcInstant) {
    super(forecastId, occurredAt);
  }
}
