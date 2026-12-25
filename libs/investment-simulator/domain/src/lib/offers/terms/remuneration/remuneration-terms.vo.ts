import {
  BusinessDayCalendar,
  CalendarDate,
  DomainError,
  EAppErrorCode,
  Rate,
  ValueObject,
} from '@investflow/shared-domain';
import Decimal from 'decimal.js';
import { EEconomicIndex } from '../../../index-histories/economic-index.enum';
import { INDEX_VALUE_CONVENTIONS } from '../../../index-histories/index-value-convention.domain-service';
import { Indexation } from '../indexation/indexation.vo';
import { AnnualSpread } from './annual-spread.vo';

// What a title pays, as contracted.
export type RemunerationTerms = FixedRateRemuneration | IndexedRemuneration;

// What a title pays without its rate, such as "the IPCA plus a rate"; null for
// a fixed rate, which follows no index.
export type RemunerationBasis = IndexedRemunerationBasis | null;

export interface IndexedRemunerationBasis {
  readonly index: EEconomicIndex;
  readonly form: EIndexedRemunerationForm;
}

// The same rate every year until maturity: 12% a.a.
export class FixedRateRemuneration extends ValueObject<RemunerationTerms> {
  private constructor(readonly annualRate: Rate) {
    super();
  }

  static create(annualRate: Rate): FixedRateRemuneration {
    return new FixedRateRemuneration(annualRate);
  }

  // The growth factor of the investment on each business day.
  get dailyGrowth(): Decimal {
    return dailyGrowthOf(this.annualRate);
  }

  get basis(): null {
    return null;
  }

  indexationUntil(): null {
    return null;
  }

  equals(other: RemunerationTerms): boolean {
    return (
      other instanceof FixedRateRemuneration &&
      this.annualRate.equals(other.annualRate)
    );
  }
}

// How a contracted rate applies to what an index earns.
export enum EIndexedRemunerationForm {
  // A share of what the index earns each day: 110% of the CDI.
  INDEX_PERCENTAGE = 'INDEX_PERCENTAGE',
  // A yearly rate compounded over the index: IPCA + 6% a.a.
  INDEX_PLUS_RATE = 'INDEX_PLUS_RATE',
}

export type IndexedRemunerationProps = {
  readonly index: EEconomicIndex;
} & (
  | {
      readonly form: EIndexedRemunerationForm.INDEX_PERCENTAGE;
      // 1.1 is 110% of the index.
      readonly rate: Rate;
    }
  | {
      readonly form: EIndexedRemunerationForm.INDEX_PLUS_RATE;
      // 0.06 is the index plus 6% a year.
      readonly rate: AnnualSpread;
    }
);

export class IndexedRemuneration extends ValueObject<RemunerationTerms> {
  private constructor(private readonly props: IndexedRemunerationProps) {
    super();
  }

  static create(props: IndexedRemunerationProps): IndexedRemuneration {
    if (!IndexedRemuneration.isContractable(props.index, props.form)) {
      throw new DomainError('Não há títulos com esta remuneração.', {
        code: EAppErrorCode.OFFER_REMUNERATION_INVARIANT,
        kind: 'unexpected',
        metadata: { index: props.index, form: props.form },
      });
    }
    return new IndexedRemuneration({ ...props });
  }

  // Titles pay a percentage of a rate, never of a variation such as inflation.
  static isContractable(
    index: EEconomicIndex,
    form: EIndexedRemunerationForm,
  ): boolean {
    return (
      form === EIndexedRemunerationForm.INDEX_PLUS_RATE ||
      INDEX_VALUE_CONVENTIONS[index].isAnnualRate
    );
  }

  get index(): EEconomicIndex {
    return this.props.index;
  }

  get basis(): IndexedRemunerationBasis {
    return { index: this.props.index, form: this.props.form };
  }

  get rate(): Rate | AnnualSpread {
    return this.props.rate;
  }

  // The growth factor of the investment on a business day in which the index
  // grew by the one given.
  dailyGrowth(indexGrowth: Decimal): Decimal {
    const { form, rate } = this.props;
    switch (form) {
      case EIndexedRemunerationForm.INDEX_PERCENTAGE:
        return indexGrowth.minus(1).times(rate.value).plus(1);
      case EIndexedRemunerationForm.INDEX_PLUS_RATE:
        return indexGrowth.times(dailyGrowthOf(rate));
    }
  }

  indexationUntil(maturityDate: CalendarDate): Indexation {
    return Indexation.underB3Default(this.index, maturityDate);
  }

  equals(other: RemunerationTerms): boolean {
    return (
      other instanceof IndexedRemuneration &&
      this.index === other.index &&
      this.props.form === other.props.form &&
      this.rate.value.equals(other.rate.value)
    );
  }
}

function dailyGrowthOf(annualRate: Rate | AnnualSpread): Decimal {
  return annualRate.value
    .plus(1)
    .pow(new Decimal(1).div(BusinessDayCalendar.DAYS_PER_YEAR));
}
