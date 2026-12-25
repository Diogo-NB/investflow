// An in-memory repository shared by the specs that read published values.
import {
  Curve,
  CurveInterval,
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
import { CurveRepository } from '../curve.repository';

export const NOW = UtcInstant.ofIso('2026-10-11T12:00:00Z');

// Specs pass vi.fn, which the library build cannot reference.
type Spy = <F extends (...args: never[]) => unknown>(implementation: F) => F;

// Holds the CDI alone, published until 31 October 2026.
export function curveFixture(spy: Spy) {
  const curve = Curve.reconstitute({
    id: 'cdi-curve',
    revision: 1,
    index: EEconomicIndex.CDI,
    intervals: [
      CurveInterval.create(
        CalendarDateRange.of(
          CalendarDate.of('2026-10-01'),
          CalendarDate.of('2026-10-31'),
        ),
        IndexValue.of('0.12'),
      ),
    ],
  });
  const curveRepository = {
    findById: spy(async (_id: string) => Result.ok(curve)),
    findByIndex: spy(async (_index: EEconomicIndex) => Result.ok(curve)),
    save: spy(async (_curve: Curve) => Result.ok(undefined)),
  } satisfies CurveRepository;
  const clock = { now: () => NOW } as unknown as Clock;

  return { curve, curveRepository, clock };
}
