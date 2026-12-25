import { CalendarDate, UtcInstant } from '@investflow/shared-domain';
import type { EEconomicIndex } from '../index-histories/economic-index.enum';
import type { SurveyedIndexMedian } from '../index-histories/index-value-convention.domain-service';
import { InvestmentSimulatorEvent } from '../investment-simulator.event';

// The values a calculation reads on the forecast changed: its steps did, or values
// published are not the ones it expected.
export class IndexForecastValuesChanged extends InvestmentSimulatorEvent {
  readonly eventType = 'IndexForecastValuesChanged';
  readonly aggregateType = 'IndexForecast';

  constructor(forecastId: string, occurredAt: UtcInstant) {
    super(forecastId, occurredAt);
  }
}

// Values of the forecast's index were published, and it has yet to be checked
// against them. Recorded for each forecast in use, so that each decides in its own
// transaction.
export class IndexForecastPublicationCheckRequested extends InvestmentSimulatorEvent {
  readonly eventType = 'IndexForecastPublicationCheckRequested';
  readonly aggregateType = 'IndexForecast';

  constructor(forecastId: string, occurredAt: UtcInstant) {
    super(forecastId, occurredAt);
  }
}

// The market's forecast took a newer survey, even when no step changed. Carries
// the medians as surveyed, because the CDI's forecast applies those of the SELIC.
export class IndexForecastSurveyApplied extends InvestmentSimulatorEvent {
  readonly eventType = 'IndexForecastSurveyApplied';
  readonly aggregateType = 'IndexForecast';
  readonly index: `${EEconomicIndex}`;
  readonly surveyDate: string;
  readonly medians: readonly {
    readonly startDate: string;
    readonly endDate: string;
    readonly value: string;
  }[];

  constructor(
    forecastId: string,
    index: EEconomicIndex,
    surveyDate: CalendarDate,
    medians: readonly SurveyedIndexMedian[],
    occurredAt: UtcInstant,
  ) {
    super(forecastId, occurredAt);
    this.index = index;
    this.surveyDate = surveyDate.toIsoString();
    this.medians = medians.map(({ period, value }) => ({
      startDate: period.start.toIsoString(),
      endDate: period.end.toIsoString(),
      value: value.value.toFixed(),
    }));
  }
}
