import { CalendarDate, UtcInstant } from '@investflow/shared-domain';
import type { EEconomicIndex } from '../curves/economic-index.enum';
import type { SurveyedIndexMedian } from '../curves/index-value-convention.domain-service';
import { InvestmentSimulatorEvent } from '../investment-simulator.event';

export class IndexForecastStepsChanged extends InvestmentSimulatorEvent {
  readonly eventType = 'IndexForecastStepsChanged';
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
