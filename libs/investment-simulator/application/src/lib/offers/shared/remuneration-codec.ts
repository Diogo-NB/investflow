import {
  EEconomicIndex,
  EIndexedRemunerationForm,
  FixedRateRemuneration,
  IndexedRemuneration,
  RemunerationTerms,
} from '@investflow/investment-simulator-domain';
import { Rate } from '@investflow/shared-domain';

const CONTRACTS = {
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
} as const satisfies Record<
  string,
  { index: EEconomicIndex; form: EIndexedRemunerationForm } | null
>;

export type RemunerationKind = keyof typeof CONTRACTS;

// The remuneration as the API and the database write it.
export interface EncodedRemuneration {
  readonly kind: RemunerationKind;
  // Decimal fraction.
  readonly rate: string;
}

export abstract class RemunerationCodec {
  static readonly KINDS = Object.keys(CONTRACTS) as readonly RemunerationKind[];

  static decode({ kind, rate }: EncodedRemuneration): RemunerationTerms {
    const contract = CONTRACTS[kind];
    return contract
      ? IndexedRemuneration.create({ ...contract, rate: Rate.of(rate) })
      : FixedRateRemuneration.create(Rate.of(rate));
  }

  static encode(terms: RemunerationTerms): EncodedRemuneration {
    if (terms instanceof FixedRateRemuneration) {
      return { kind: 'PREFIXED', rate: terms.annualRate.value.toString() };
    }
    const { index, form, rate } = terms;
    const kind = RemunerationCodec.KINDS.find(
      (candidate) =>
        CONTRACTS[candidate]?.index === index &&
        CONTRACTS[candidate]?.form === form,
    );
    if (!kind) throw new Error(`No remuneration kind for ${index} ${form}`);
    return { kind, rate: rate.value.toString() };
  }

  // Null for a fixed rate.
  static indexOf(kind: RemunerationKind): EEconomicIndex | null {
    return CONTRACTS[kind]?.index ?? null;
  }
}
