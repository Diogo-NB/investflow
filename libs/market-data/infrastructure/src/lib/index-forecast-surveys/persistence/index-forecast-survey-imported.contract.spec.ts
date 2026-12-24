import { IndexForecastSurveyImportedContract } from '@investflow/market-data-contracts';
import {
  EPublishedIndex,
  ForecastMedian,
  IndexForecastSurveyImported,
} from '@investflow/market-data-domain';
import { CalendarDate, UtcInstant } from '@investflow/shared-domain';
import Decimal from 'decimal.js';

// The domain may not import the contract, so this assignment is what ties the
// event's serialized shape to it; a mismatch fails the typecheck target.
describe('IndexForecastSurveyImported', () => {
  it.each([EPublishedIndex.IPCA, EPublishedIndex.SELIC_TARGET] as const)(
    'of the %s serializes to its contract',
    (index) => {
      const event = new IndexForecastSurveyImported(
        'survey-1',
        index,
        CalendarDate.of('2026-12-18'),
        [ForecastMedian.ofYear(2030, new Decimal('0.0395'))],
        UtcInstant.ofIso('2026-12-21T14:00:00.000Z'),
      );

      const serialized: IndexForecastSurveyImportedContract = {
        ...event,
        occurredAt: event.occurredAt.toISOString(),
      };

      expect(serialized).toMatchObject({
        eventType: 'IndexForecastSurveyImported',
        context: 'market-data',
        aggregateType: 'IndexForecastSurvey',
        aggregateId: 'survey-1',
        index,
        surveyDate: '2026-12-18',
        medians: [
          { startDate: '2030-01-01', endDate: '2030-12-31', value: '0.0395' },
        ],
      });
    },
  );
});
