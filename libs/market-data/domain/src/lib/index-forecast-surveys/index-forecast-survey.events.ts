import { CalendarDate, UtcInstant } from '@investflow/shared-domain';
import { MarketDataEvent } from '../market-data.event';
import { ForecastIndex } from './forecast-index.type';
import { ForecastMedian } from './forecast-median.vo';

export class IndexForecastSurveyImported extends MarketDataEvent {
  readonly eventType = 'IndexForecastSurveyImported';
  readonly aggregateType = 'IndexForecastSurvey';
  readonly index: `${ForecastIndex}`;
  readonly surveyDate: string;
  readonly medians: readonly {
    readonly startDate: string;
    readonly endDate: string;
    readonly value: string;
  }[];

  constructor(
    surveyId: string,
    index: ForecastIndex,
    surveyDate: CalendarDate,
    medians: readonly ForecastMedian[],
    occurredAt: UtcInstant,
  ) {
    super(surveyId, occurredAt);
    this.index = index;
    this.surveyDate = surveyDate.toIsoString();
    this.medians = medians.map(({ period, value }) => ({
      startDate: period.start.toIsoString(),
      endDate: period.end.toIsoString(),
      value: value.toFixed(),
    }));
  }
}
