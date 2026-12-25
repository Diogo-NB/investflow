import { ValueObject } from '@investflow/shared-domain';
import type { EEconomicIndex } from '../index-histories/economic-index.enum';
import {
  Indexation,
  MonthlyIndexation,
} from './terms/indexation/indexation.vo';

export interface MinimumTermProps {
  // Null when there is none.
  readonly standardMonths: number | null;
  // Of a title corrected every month by a price index.
  readonly monthlyIndexationMonths: number | null;
}

export interface MinimumTermRequirement {
  readonly months: number | null;
  // The index that makes this one apply; null for the standard one.
  readonly correctedBy: EEconomicIndex | null;
}

// How long a type of title must last, which regulation sets longer when a price
// index corrects it every month.
export class MinimumTerm extends ValueObject<MinimumTerm> {
  private constructor(private readonly props: MinimumTermProps) {
    super();
  }

  static of(props: MinimumTermProps): MinimumTerm {
    return new MinimumTerm({ ...props });
  }

  get standardMonths(): number | null {
    return this.props.standardMonths;
  }

  get monthlyIndexationMonths(): number | null {
    return this.props.monthlyIndexationMonths;
  }

  requirementFor(indexation: Indexation | null): MinimumTermRequirement {
    return indexation instanceof MonthlyIndexation
      ? { months: this.monthlyIndexationMonths, correctedBy: indexation.index }
      : { months: this.standardMonths, correctedBy: null };
  }

  equals(other: MinimumTerm): boolean {
    return (
      this.standardMonths === other.standardMonths &&
      this.monthlyIndexationMonths === other.monthlyIndexationMonths
    );
  }
}
