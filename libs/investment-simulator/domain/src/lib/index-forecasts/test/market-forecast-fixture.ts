import { CalendarDate, UtcInstant } from '@investflow/shared-domain';
import type { EEconomicIndex } from '../../index-histories/economic-index.enum';
import type { SurveyedIndexMedian } from '../../index-histories/index-value-convention.domain-service';
import {
  targetSelicMedians,
  type TargetSelicSurveyDate,
} from '../../index-histories/test/target-selic-survey-fixture';
import { IndexForecast } from '../index-forecast.aggregate';

const AT = UtcInstant.ofIso('2026-12-24T12:00:00Z');

// As the first migration creates it.
export function unsurveyedMarketForecast(index: EEconomicIndex): IndexForecast {
  return IndexForecast.reconstitute({
    id: `market-${index}`,
    ownerId: null,
    index,
    name: 'Do mercado',
    steps: [],
    survey: null,
    revision: 1,
    valuesRevision: 1,
    valuesRevisionPublishedThrough: CalendarDate.of('2026-12-23'),
    deletedAt: null,
  });
}

export function surveyedMarketForecast({
  index,
  surveyDate,
  medians,
}: {
  readonly index: EEconomicIndex;
  readonly surveyDate: string;
  readonly medians: readonly SurveyedIndexMedian[];
}): IndexForecast {
  const applied = unsurveyedMarketForecast(index).applySurvey({
    surveyDate: CalendarDate.of(surveyDate),
    medians,
    publishedThrough: CalendarDate.of(surveyDate),
    occurredAt: AT,
  });
  if (applied.isErr()) throw applied.error;
  return applied.value.markPersisted();
}

export const focusForecast = (
  index: EEconomicIndex,
  surveyDate: TargetSelicSurveyDate,
) =>
  surveyedMarketForecast({
    index,
    surveyDate,
    medians: targetSelicMedians(surveyDate),
  });
