export const PUBLISHED_INDEX_VALUES_IMPORTED = 'PublishedIndexValuesImported';

export interface PublishedIndexValuesImportedContract {
  readonly eventId: string;
  readonly eventType: typeof PUBLISHED_INDEX_VALUES_IMPORTED;
  readonly version: number;
  readonly context: 'market-data';
  readonly aggregateType: 'PublishedIndexSeries';
  readonly aggregateId: string;
  readonly occurredAt: string;
  readonly index: 'CDI' | 'SELIC' | 'SELIC_TARGET' | 'USD_PTAX_SELL' | 'IPCA';
  // Oldest first. A value is a decimal string: a fraction for rates (13.65% is
  // 0.1365), and reais per US dollar for USD_PTAX_SELL. An IPCA value is the
  // change over one month, dated its first day: 0.46% is 0.0046, and deflation
  // is negative.
  readonly values: readonly {
    readonly referenceDate: string;
    readonly value: string;
  }[];
}
