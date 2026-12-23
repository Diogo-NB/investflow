import { CalendarDate, ValueObject } from '@investflow/shared-domain';
import Decimal from 'decimal.js';

export class PublishedIndexValue extends ValueObject<PublishedIndexValue> {
  private constructor(
    // The first day of the month a monthly index measures.
    readonly referenceDate: CalendarDate,
    // In the index's own unit: a fraction for rates and monthly variations,
    // reais for USD_PTAX_SELL.
    readonly value: Decimal,
  ) {
    super();
  }

  static of(referenceDate: CalendarDate, value: Decimal): PublishedIndexValue {
    return new PublishedIndexValue(referenceDate, value);
  }

  equals(other: PublishedIndexValue): boolean {
    return (
      this.referenceDate.equals(other.referenceDate) &&
      this.value.equals(other.value)
    );
  }
}
