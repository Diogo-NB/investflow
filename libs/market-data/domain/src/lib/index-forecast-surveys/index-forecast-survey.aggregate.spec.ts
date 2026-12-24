import {
  CalendarDate,
  CalendarDateRange,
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

  const periodOf = (start: string, end: string) =>
    CalendarDateRange.of(CalendarDate.of(start), CalendarDate.of(end));

  it.each([
    [EPublishedIndex.IPCA, '2028-02-01', '2028-02-29'],
    [EPublishedIndex.IPCA, '2030-01-01', '2030-12-31'],
    [EPublishedIndex.SELIC_TARGET, '2027-01-28', '2027-03-17'],
    // After Corpus Christi, the day after the decision.
    [EPublishedIndex.SELIC_TARGET, '2025-06-20', '2025-07-30'],
    [EPublishedIndex.SELIC_TARGET, '2030-12-05', '2030-12-31'],
  ] as const)(
    'accepts a median of the %s from %s to %s',
    (index, start, end) => {
      const median = ForecastMedian.restore(
        periodOf(start, end),
        new Decimal('0.1'),
      );

      expect(
        IndexForecastSurvey.create({ ...survey, index, medians: [median] }, AT)
          .value.index,
      ).toBe(index);
    },
  );

  it.each([
    [EPublishedIndex.IPCA, '2027-01-28', '2027-03-17'],
    [EPublishedIndex.IPCA, '2027-02-01', '2027-03-31'],
    [EPublishedIndex.IPCA, '2027-01-01', '2028-12-31'],
    // October 2026 starts on the day after a Wednesday.
    [EPublishedIndex.SELIC_TARGET, '2026-10-01', '2026-10-31'],
    [EPublishedIndex.SELIC_TARGET, '2027-01-01', '2027-12-31'],
    [EPublishedIndex.SELIC_TARGET, '2027-12-09', '2028-01-26'],
  ] as const)(
    'rejects a median of the %s from %s to %s',
    (index, start, end) => {
      const median = ForecastMedian.restore(
        periodOf(start, end),
        new Decimal('0.1'),
      );

      const { error } = IndexForecastSurvey.create(
        { ...survey, index, medians: [median] },
        AT,
      );

      expect(error.code).toBe(
        EAppErrorCode.INDEX_FORECAST_MEDIAN_PERIOD_INVALID,
      );
      expect(error.metadata).toMatchObject({ startDate: start, endDate: end });
    },
  );
});
