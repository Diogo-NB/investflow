import { CalendarDate, ValueObject } from '@investflow/shared-domain';
import type { EEconomicIndex } from '../curves/economic-index.enum';
import {
  type ExpectedIndexSteps,
  IndexValuesUsedBuilder,
  type PublishedIndexValues,
} from './index-values-used-builder.domain-service';

// The values of an index published after a date, and what they changed for those
// who expected others.
export class IndexValuePublication extends ValueObject<IndexValuePublication> {
  private constructor(
    private readonly current: PublishedIndexValues,
    private readonly previous: PublishedIndexValues,
  ) {
    super();
  }

  // The curve as it is now, and the last date it had before.
  static of(
    { index, intervals }: PublishedIndexValues,
    previousPublishedThrough: CalendarDate,
  ): IndexValuePublication {
    return new IndexValuePublication(
      { index, intervals },
      {
        index,
        intervals: intervals
          .filter(({ range }) => !range.start.isAfter(previousPublishedThrough))
          .map((interval) =>
            interval.range.end.isAfter(previousPublishedThrough)
              ? interval.endingOn(previousPublishedThrough)
              : interval,
          ),
      },
    );
  }

  get index(): EEconomicIndex {
    return this.current.index;
  }

  private get previousPublishedThrough(): CalendarDate {
    return lastDateOf(this.previous);
  }

  changesValuesOn(forecast: ExpectedIndexSteps): boolean {
    const firstDate = this.previousPublishedThrough.addDays(1);
    const before = IndexValuesUsedBuilder.build(
      this.previous,
      forecast,
    ).changesBetween(firstDate);
    const after = IndexValuesUsedBuilder.build(
      this.current,
      forecast,
    ).changesBetween(firstDate);
    return (
      before.length !== after.length ||
      before.some(
        ({ date, value }, i) =>
          !date.equals(after[i].date) || !value.equals(after[i].value),
      )
    );
  }

  equals(other: IndexValuePublication): boolean {
    return (
      this.previousPublishedThrough.equals(other.previousPublishedThrough) &&
      IndexValuesUsedBuilder.build(this.current, null).equals(
        IndexValuesUsedBuilder.build(other.current, null),
      )
    );
  }
}

function lastDateOf({ intervals }: PublishedIndexValues): CalendarDate {
  return intervals[intervals.length - 1].range.end;
}
