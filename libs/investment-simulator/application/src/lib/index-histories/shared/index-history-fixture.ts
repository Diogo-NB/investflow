// An in-memory repository shared by the specs that read published values.
import {
  IndexHistory,
  IndexValueInterval,
  EEconomicIndex,
  IndexValue,
} from '@investflow/investment-simulator-domain';
import { Clock } from '@investflow/shared-application';
import {
  CalendarDate,
  CalendarDateRange,
  Result,
  UtcInstant,
} from '@investflow/shared-domain';
import { IndexHistoryRepository } from '../index-history.repository';

export const NOW = UtcInstant.ofIso('2026-10-11T12:00:00Z');

// Specs pass vi.fn, which the library build cannot reference.
type Spy = <F extends (...args: never[]) => unknown>(implementation: F) => F;

// Holds the CDI alone, published until 31 October 2026.
export function indexHistoryFixture(spy: Spy) {
  const history = IndexHistory.reconstitute({
    id: 'cdi-history',
    revision: 1,
    index: EEconomicIndex.CDI,
    intervals: [
      IndexValueInterval.create(
        CalendarDateRange.of(
          CalendarDate.of('2026-10-01'),
          CalendarDate.of('2026-10-31'),
        ),
        IndexValue.of('0.12'),
      ),
    ],
  });
  const historyRepository = {
    findById: spy(async (_id: string) => Result.ok(history)),
    findByIndex: spy(async (_index: EEconomicIndex) => Result.ok(history)),
    save: spy(async (_history: IndexHistory) => Result.ok(undefined)),
  } satisfies IndexHistoryRepository;
  const clock = { now: () => NOW } as unknown as Clock;

  return { history, historyRepository, clock };
}
