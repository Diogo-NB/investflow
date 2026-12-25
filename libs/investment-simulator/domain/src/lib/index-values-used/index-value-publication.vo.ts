import { CalendarDate, ValueObject } from '@investflow/shared-domain';
import type { EEconomicIndex } from '../index-histories/economic-index.enum';
import {
  type ExpectedIndexSteps,
  IndexValuesUsedBuilder,
  type PublishedIndexIntervals,
} from './index-values-used-builder.domain-service';

// The values of an index published after a date, and what they changed for those
// who expected others.
export class IndexValuePublication extends ValueObject<IndexValuePublication> {
  private constructor(
    private readonly current: PublishedIndexIntervals,
    private readonly previous: PublishedIndexIntervals,
  ) {
    super();
  }

  // What is published now, and the last date that was before.
  static of(
    { index, intervals }: PublishedIndexIntervals,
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
    ).changesFrom(firstDate);
    const after = IndexValuesUsedBuilder.build(
      this.current,
      forecast,
    ).changesFrom(firstDate);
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
      this.index === other.index &&
      this.current.intervals.length === other.current.intervals.length &&
      this.current.intervals.every((interval, i) =>
        interval.equals(other.current.intervals[i]),
      )
    );
  }
}

function lastDateOf({ intervals }: PublishedIndexIntervals): CalendarDate {
  return intervals[intervals.length - 1].range.end;
}
