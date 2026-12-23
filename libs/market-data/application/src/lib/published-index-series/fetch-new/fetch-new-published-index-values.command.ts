import { EPublishedIndex } from '@investflow/market-data-domain';
import { CalendarDate } from '@investflow/shared-domain';

export interface FetchNewPublishedIndexValuesCommandInput {
  readonly index: EPublishedIndex;
  // Null starts the day after the last stored value.
  readonly startDate: CalendarDate | null;
  // Included; null goes through today.
  readonly endDate: CalendarDate | null;
}

export class FetchNewPublishedIndexValuesCommand {
  private constructor(
    readonly index: EPublishedIndex,
    readonly startDate: CalendarDate | null,
    readonly endDate: CalendarDate | null,
  ) {}

  static of({
    index,
    startDate,
    endDate,
  }: FetchNewPublishedIndexValuesCommandInput): FetchNewPublishedIndexValuesCommand {
    return new FetchNewPublishedIndexValuesCommand(index, startDate, endDate);
  }
}
