import {
  AggregateRoot,
  Result,
  Revision,
  UtcInstant,
} from '@investflow/shared-domain';
import { IndexValueInterval } from './index-value-interval.vo';
import {
  IndexHistoryGapError,
  InvalidIndexHistoryError,
} from './index-history.error';
import { PublishedIndexValuesApplied } from './index-history.events';
import { EEconomicIndex } from './economic-index.enum';
import {
  INDEX_VALUE_CONVENTIONS,
  PublishedIndexValue,
} from './index-value-convention.domain-service';

// Changed only by behavior methods; readonly fields never change.
interface IndexHistoryProps {
  // Fixes the value convention.
  readonly index: EEconomicIndex;
  // Sorted by date, with no gaps, and never empty.
  intervals: readonly IndexValueInterval[];
}

export type ReconstituteIndexHistoryProps = IndexHistoryProps & {
  readonly id: string;
  readonly revision: number;
};

// The values the Banco Central published for an index. The database starts with
// one for each index, so no operation creates one.
export class IndexHistory extends AggregateRoot {
  private constructor(
    id: string,
    private readonly props: IndexHistoryProps,
    revision: Revision,
  ) {
    super(id, revision);
  }

  static reconstitute({
    id,
    revision,
    ...state
  }: ReconstituteIndexHistoryProps): IndexHistory {
    return new IndexHistory(id, { ...state }, Revision.restore(revision));
  }

  get index(): EEconomicIndex {
    return this.props.index;
  }

  get intervals(): readonly IndexValueInterval[] {
    return [...this.props.intervals];
  }

  get lastInterval(): IndexValueInterval {
    return this.props.intervals[this.props.intervals.length - 1];
  }

  // Sorted by date. Dates up to the last one published are ignored, so a
  // redelivered or late value changes nothing.
  applyPublishedValues(
    values: readonly PublishedIndexValue[],
    occurredAt: UtcInstant,
  ): Result<this, InvalidIndexHistoryError | IndexHistoryGapError> {
    const newer = values.filter(({ referenceDate }) =>
      referenceDate.isAfter(this.lastInterval.range.end),
    );
    if (newer.length === 0) return Result.ok(this);

    const convention = INDEX_VALUE_CONVENTIONS[this.props.index];
    const intervals = [...this.props.intervals];
    for (const published of newer) {
      const last = intervals[intervals.length - 1];
      const continued = convention.continueInterval(last, published);
      if (continued.isErr()) return continued;
      intervals.splice(-1, 1, ...continued.value);
    }
    this.props.intervals = intervals;
    this.revisionTracker.increment();
    return Result.ok(
      this.apply(new PublishedIndexValuesApplied(this.id, occurredAt)),
    );
  }
}
