import {
  AnnualSpread,
  EEconomicIndex,
  EIndexedRemunerationForm,
  FixedRateRemuneration,
  IndexedRemuneration,
  RemunerationBasis,
  RemunerationTerms,
} from '@investflow/investment-simulator-domain';
import { Rate } from '@investflow/shared-domain';

const BASES = {
  PREFIXED: null,
  CDI_PERCENTAGE: {
    index: EEconomicIndex.CDI,
    form: EIndexedRemunerationForm.INDEX_PERCENTAGE,
  },
  SELIC_PERCENTAGE: {
    index: EEconomicIndex.SELIC,
    form: EIndexedRemunerationForm.INDEX_PERCENTAGE,
  },
  CDI_PLUS: {
    index: EEconomicIndex.CDI,
    form: EIndexedRemunerationForm.INDEX_PLUS_RATE,
  },
  SELIC_PLUS: {
    index: EEconomicIndex.SELIC,
    form: EIndexedRemunerationForm.INDEX_PLUS_RATE,
  },
  IPCA_PLUS: {
    index: EEconomicIndex.IPCA,
    form: EIndexedRemunerationForm.INDEX_PLUS_RATE,
  },
} as const satisfies Record<string, RemunerationBasis>;

export type RemunerationKind = keyof typeof BASES;

// The remuneration as the API and the database write it.
export interface EncodedRemuneration {
  readonly kind: RemunerationKind;
  // Decimal fraction.
  readonly rate: string;
}

export abstract class RemunerationCodec {
  static readonly KINDS = Object.keys(BASES) as readonly RemunerationKind[];

  static decode({ kind, rate }: EncodedRemuneration): RemunerationTerms {
    const basis = BASES[kind];
    switch (basis?.form) {
      case undefined:
        return FixedRateRemuneration.create(Rate.of(rate));
      case EIndexedRemunerationForm.INDEX_PERCENTAGE:
        return IndexedRemuneration.create({ ...basis, rate: Rate.of(rate) });
      case EIndexedRemunerationForm.INDEX_PLUS_RATE:
        return IndexedRemuneration.create({
          ...basis,
          rate: AnnualSpread.of(rate),
        });
    }
  }

  static encode(terms: RemunerationTerms): EncodedRemuneration {
    const rate =
      terms instanceof FixedRateRemuneration ? terms.annualRate : terms.rate;
    return {
      kind: RemunerationCodec.kindOf(terms.basis),
      rate: rate.value.toString(),
    };
  }

  static kindOf(basis: RemunerationBasis): RemunerationKind {
    const kind = RemunerationCodec.KINDS.find(
      (candidate) =>
        BASES[candidate]?.index === basis?.index &&
        BASES[candidate]?.form === basis?.form,
    );
    if (!kind) {
      throw new Error(
        `No remuneration kind for ${basis?.index} ${basis?.form}`,
      );
    }
    return kind;
  }

  // Null for a fixed rate.
  static indexOf(kind: RemunerationKind): EEconomicIndex | null {
    return BASES[kind]?.index ?? null;
  }
}
