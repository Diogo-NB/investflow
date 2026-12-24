import { formatPercentOf } from '../../decimals/format-decimal';

export type TitleType = 'CDB' | 'LCI' | 'LCA' | 'TREASURY_BOND';
export type RedemptionKind = 'AT_MATURITY' | 'DAILY';
export type RemunerationKind =
  | 'PREFIXED'
  | 'CDI_PERCENTAGE'
  | 'SELIC_PERCENTAGE'
  | 'CDI_PLUS'
  | 'SELIC_PLUS'
  | 'IPCA_PLUS';
export type EconomicIndex = 'CDI' | 'SELIC' | 'IPCA';

export const TITLE_TYPE_LABELS: Record<TitleType, string> = {
  CDB: 'CDB',
  LCI: 'LCI',
  LCA: 'LCA',
  TREASURY_BOND: 'Tesouro Direto',
};

export const TITLE_TYPES = Object.keys(
  TITLE_TYPE_LABELS,
) as readonly TitleType[];

export interface RemunerationTerms {
  readonly kind: RemunerationKind;
  // Decimal fraction: 0.12 is 12% a.a., 1.1 is 110% of the index, and 0.015 is
  // the index + 1.5% a.a.
  readonly rate: string;
}

function overIndex(index: EconomicIndex, ratePercent: string): string {
  return ratePercent.startsWith('−')
    ? `${index} − ${ratePercent.slice(1)}% a.a.`
    : `${index} + ${ratePercent}% a.a.`;
}

// What screens say about each kind, in the order they list them.
export const REMUNERATIONS: Record<
  RemunerationKind,
  {
    readonly label: string;
    // Null when it follows none.
    readonly index: EconomicIndex | null;
    // Whether the rate adds to the index, so it can also be zero or negative.
    readonly isRateOverIndex: boolean;
    // Beside the field where the rate is typed, and its placeholder.
    readonly rateUnit: string;
    readonly rateExample: string;
    readonly describe: (ratePercent: string) => string;
  }
> = {
  PREFIXED: {
    label: 'Prefixado',
    index: null,
    isRateOverIndex: false,
    rateUnit: '% ao ano',
    rateExample: '12,5',
    describe: (rate) => `${rate}% a.a.`,
  },
  CDI_PERCENTAGE: {
    label: '% do CDI',
    index: 'CDI',
    isRateOverIndex: false,
    rateUnit: '% do CDI',
    rateExample: '110',
    describe: (rate) => `${rate}% do CDI`,
  },
  SELIC_PERCENTAGE: {
    label: '% da SELIC',
    index: 'SELIC',
    isRateOverIndex: false,
    rateUnit: '% da SELIC',
    rateExample: '100',
    describe: (rate) => `${rate}% da SELIC`,
  },
  CDI_PLUS: {
    label: 'CDI + taxa',
    index: 'CDI',
    isRateOverIndex: true,
    rateUnit: '% ao ano + CDI',
    rateExample: '1,5',
    describe: (rate) => overIndex('CDI', rate),
  },
  SELIC_PLUS: {
    label: 'SELIC + taxa',
    index: 'SELIC',
    isRateOverIndex: true,
    rateUnit: '% ao ano + SELIC',
    rateExample: '1,5',
    describe: (rate) => overIndex('SELIC', rate),
  },
  IPCA_PLUS: {
    label: 'IPCA + taxa',
    index: 'IPCA',
    isRateOverIndex: true,
    rateUnit: '% ao ano + IPCA',
    rateExample: '6',
    describe: (rate) => overIndex('IPCA', rate),
  },
};

export const REMUNERATION_KINDS = Object.keys(
  REMUNERATIONS,
) as readonly RemunerationKind[];

// The name each bond of the Tesouro Direto is sold with; undefined for the
// remunerations none pays.
const TREASURY_BONDS: Partial<Record<RemunerationKind, string>> = {
  PREFIXED: 'Tesouro Prefixado',
  SELIC_PLUS: 'Tesouro Selic',
  IPCA_PLUS: 'Tesouro IPCA+',
};

/** How a remuneration is named among those a title is sold with. */
export function remunerationKindLabel(
  titleType: TitleType,
  kind: RemunerationKind,
): string {
  return (
    (titleType === 'TREASURY_BOND' ? TREASURY_BONDS[kind] : undefined) ??
    REMUNERATIONS[kind].label
  );
}

export const REDEMPTION_LABELS: Record<RedemptionKind, string> = {
  DAILY: 'Diária',
  AT_MATURITY: 'No vencimento',
};

export function remunerationLabel({ kind, rate }: RemunerationTerms): string {
  return REMUNERATIONS[kind].describe(formatPercentOf(rate));
}

interface TitleTerms {
  readonly titleType: TitleType;
  readonly remunerationTerms: RemunerationTerms;
  readonly maturityDate: string;
}

/** A bond of the Tesouro Direto carries its maturity year in its name. */
export function titleLabel(offer: TitleTerms): string {
  return offer.titleType === 'TREASURY_BOND'
    ? `${remunerationKindLabel(offer.titleType, offer.remunerationTerms.kind)} ${offer.maturityDate.slice(0, 4)}`
    : TITLE_TYPE_LABELS[offer.titleType];
}

// The terms identify an offer, so they lead wherever one is shown.
export function offerTermsLabel(offer: TitleTerms): string {
  const separator = offer.titleType === 'TREASURY_BOND' ? ' · ' : ' ';
  return `${titleLabel(offer)}${separator}${remunerationLabel(offer.remunerationTerms)}`;
}

export function issuerAndNameLabel(offer: {
  readonly issuerName: string | null;
  readonly name: string | null;
}): string {
  return [offer.issuerName ?? 'Sem emissor', offer.name]
    .filter(Boolean)
    .join(' · ');
}
