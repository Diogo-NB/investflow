import type { TitleTypeOption } from '../../simulations/models/simulation.types';
import type {
  RedemptionKind,
  RemunerationKind,
  TitleType,
} from '../models/offer-terms';

/** What the API says a title is sold with; every title type is listed. */
export function titleTypeOption(
  titleTypes: readonly TitleTypeOption[],
  titleType: TitleType,
): TitleTypeOption | undefined {
  return titleTypes.find((option) => option.titleType === titleType);
}

export function titleRemuneration(
  option: TitleTypeOption | undefined,
  kind: RemunerationKind,
): TitleTypeOption['remunerations'][number] | undefined {
  return option?.remunerations.find(
    (remuneration) => remuneration.kind === kind,
  );
}

export function maturityDayMessage(maturityDay: number): string {
  return `Este título vence sempre no dia ${maturityDay}.`;
}

/** For a title that can mature on a day that is not a business day. */
export function maturityDayHint(maturityDay: number): string {
  return `Vence sempre no dia ${maturityDay}; se não for dia útil, é pago no próximo.`;
}

interface TitleTerms {
  readonly titleType: TitleType;
  readonly issuerName: string;
  readonly remunerationKind: RemunerationKind;
  readonly rate: string;
  readonly redemptionKind: RedemptionKind;
}

/** The typed terms moved to another title, keeping those it is sold with. */
export function termsForTitleType(
  terms: TitleTerms,
  titleType: TitleType,
  titleTypes: readonly TitleTypeOption[],
): TitleTerms {
  const option = titleTypeOption(titleTypes, titleType);
  if (!option) return { ...terms, titleType };
  const before = titleTypeOption(titleTypes, terms.titleType);
  const keepsRemuneration =
    titleRemuneration(option, terms.remunerationKind) !== undefined;
  return {
    titleType,
    issuerName:
      option.fixedIssuerName ??
      (before?.fixedIssuerName ? '' : terms.issuerName),
    remunerationKind: keepsRemuneration
      ? terms.remunerationKind
      : option.remunerations[0].kind,
    // The rate's unit depends on the kind.
    rate: keepsRemuneration ? terms.rate : '',
    redemptionKind: option.redemptionKinds.includes(terms.redemptionKind)
      ? terms.redemptionKind
      : option.redemptionKinds[0],
  };
}
