import {
  CalendarDate,
  CalendarMonth,
  EAppErrorCode,
  UtcInstant,
} from '@investflow/shared-domain';
import Decimal from 'decimal.js';
import { EPublishedIndex } from '../published-index-series/published-index.enum';
import { ForecastMedian } from './forecast-median.vo';
import { IndexForecastSurvey } from './index-forecast-survey.aggregate';

const AT = UtcInstant.ofIso('2026-12-21T14:00:00Z');
const survey = {
  index: EPublishedIndex.IPCA,
  surveyDate: CalendarDate.of('2026-12-18'),
} as const;

describe('IndexForecastSurvey', () => {
  it('records the medians of whole months and years', () => {
    const created = IndexForecastSurvey.create(
      {
        ...survey,
        medians: [
          ForecastMedian.ofMonth(
            CalendarMonth.containing(CalendarDate.of('2028-02-01')),
            new Decimal('0.0047'),
          ),
          ForecastMedian.ofYear(2030, new Decimal('0.0395')),
        ],
      },
      AT,
    ).value;

    expect(created.getDomainEvents()).toEqual([
      expect.objectContaining({
        aggregateId: created.id,
        index: 'IPCA',
        surveyDate: '2026-12-18',
        medians: [
          { startDate: '2028-02-01', endDate: '2028-02-29', value: '0.0047' },
          { startDate: '2030-01-01', endDate: '2030-12-31', value: '0.0395' },
        ],
      }),
    ]);
  });

  it('rejects a survey with no medians', () => {
    expect(
      IndexForecastSurvey.create({ ...survey, medians: [] }, AT).error.code,
    ).toBe(EAppErrorCode.INDEX_FORECAST_SURVEY_EMPTY);
  });
});
