import { z } from 'zod';
import {
  isInAcceptedYears,
  outsideAcceptedYearsMessage,
} from '../../business-calendar/business-calendar';
import { isIsoDate, todayInSaoPaulo } from '../../dates/calendar-date';
import {
  fitsDecimalStorage,
  isAboveMinusOne,
  isPositiveDecimal,
  parseBrazilianDecimal,
  shiftDecimal,
  toBrazilianInput,
} from '../../decimals/decimal-string';
import {
  REMUNERATION_KINDS,
  REMUNERATIONS,
  TITLE_TYPES,
  type RedemptionKind,
  type RemunerationKind,
  type TitleType,
} from '../models/offer-terms';
import type {
  OfferEdit,
  OfferSummary,
  OfferTermsInput,
} from '../models/offer.types';
import type { TitleTypeOption } from '../../simulations/models/simulation.types';
import {
  maturityDayMessage,
  titleRemuneration,
  titleTypeOption,
} from './title-type-terms';

// Refinements don't abort, so object-level rules still run; each one passes
// what an earlier refinement already reports to keep one message per field.
export const requiredDate = z
  .string()
  .refine((value) => value !== '', 'Informe a data.')
  .refine(
    (value) => value === '' || isIsoDate(value),
    'Informe uma data válida no formato DD/MM/AAAA.',
  )
  .refine(
    (value) => !isIsoDate(value) || isInAcceptedYears(value, todayInSaoPaulo()),
    { error: () => outsideAcceptedYearsMessage(todayInSaoPaulo()) },
  );

export function decimalText(empty: string) {
  return z
    .string()
    .refine((value) => value.trim() !== '', empty)
    .refine(
      (value) => value.trim() === '' || parseBrazilianDecimal(value) !== null,
      'Use apenas números, como 10.000,50.',
    );
}

export function isPositiveOrUnreadable(text: string): boolean {
  const decimal = parseBrazilianDecimal(text);
  return decimal === null || isPositiveDecimal(decimal);
}

export function validatedDecimal(text: string): string {
  const parsed = parseBrazilianDecimal(text);
  if (parsed === null) throw new Error('Form values must be validated first');
  return parsed;
}

/** The fields every offer's terms are typed with, in any form. */
export const offerTermFields = {
  titleType: z.enum(TITLE_TYPES),
  issuerName: z.string().max(100, 'Use até 100 caracteres.'),
  remunerationKind: z.enum(REMUNERATION_KINDS),
  // Percentage in the kind's unit: "110" (% do CDI), "12,5" (% a.a.) or "1,5"
  // (CDI + 1,5% a.a.).
  rate: decimalText('Informe a taxa.').refine((value) => {
    const decimal = parseBrazilianDecimal(value);
    return decimal === null || fitsDecimalStorage(shiftDecimal(decimal, -2));
  }, 'Taxa com casas decimais demais.'),
  maturityDate: requiredDate,
  redemptionKind: z.enum(['AT_MATURITY', 'DAILY']),
};

export interface OfferFormValues {
  // Blank when the offer has no name.
  name: string;
  titleType: TitleType;
  // Blank when the offer has no issuer.
  issuerName: string;
  remunerationKind: RemunerationKind;
  rate: string;
  maturityDate: string;
  redemptionKind: RedemptionKind;
}

export type OfferField = keyof OfferFormValues;

/** The rules that relate one term to another, in any form that types them. */
export function refineOfferTerms(
  {
    titleType,
    remunerationKind,
    rate,
    maturityDate,
  }: Pick<
    OfferFormValues,
    'titleType' | 'remunerationKind' | 'rate' | 'maturityDate'
  >,
  titleTypes: readonly TitleTypeOption[],
  context: z.RefinementCtx,
): void {
  const { maturityDay = null } =
    titleRemuneration(
      titleTypeOption(titleTypes, titleType),
      remunerationKind,
    ) ?? {};
  if (
    maturityDay !== null &&
    isIsoDate(maturityDate) &&
    Number(maturityDate.slice(8)) !== maturityDay
  ) {
    context.addIssue({
      code: 'custom',
      path: ['maturityDate'],
      message: maturityDayMessage(maturityDay),
    });
  }
  if (!REMUNERATIONS[remunerationKind].isRateOverIndex) {
    if (!isPositiveOrUnreadable(rate)) {
      context.addIssue({
        code: 'custom',
        path: ['rate'],
        message: 'A taxa deve ser maior que zero.',
      });
    }
    return;
  }
  const decimal = parseBrazilianDecimal(rate);
  if (decimal !== null && !isAboveMinusOne(shiftDecimal(decimal, -2))) {
    context.addIssue({
      code: 'custom',
      path: ['rate'],
      message: 'A taxa somada ao índice deve ser maior que -100%.',
    });
  }
}

export function offerFormSchema(titleTypes: readonly TitleTypeOption[]) {
  return z
    .object({
      name: z.string().max(100, 'Use até 100 caracteres.'),
      ...offerTermFields,
    })
    .superRefine((values, context) =>
      refineOfferTerms(values, titleTypes, context),
    );
}

export function blankOfferValues(): OfferFormValues {
  return {
    name: '',
    titleType: 'CDB',
    issuerName: '',
    remunerationKind: 'CDI_PERCENTAGE',
    rate: '',
    maturityDate: '',
    redemptionKind: 'AT_MATURITY',
  };
}

export function offerValues(offer: OfferSummary): OfferFormValues {
  return {
    name: offer.name ?? '',
    titleType: offer.titleType,
    issuerName: offer.issuerName ?? '',
    remunerationKind: offer.remunerationTerms.kind,
    rate: toBrazilianInput(shiftDecimal(offer.remunerationTerms.rate, 2)),
    maturityDate: offer.maturityDate,
    redemptionKind: offer.redemptionTerms.kind,
  };
}

/** Converts validated form values into the offer's terms. */
export function toOfferInput(values: OfferFormValues): OfferTermsInput {
  return {
    titleType: values.titleType,
    name: values.name.trim() || null,
    issuerName: values.issuerName.trim() || null,
    maturityDate: values.maturityDate,
    redemptionTerms: { kind: values.redemptionKind },
    remunerationTerms: {
      kind: values.remunerationKind,
      rate: shiftDecimal(validatedDecimal(values.rate), -2),
    },
  };
}

/**
 * The fields that differ from the offer the editor started from. Both sides
 * go through the same conversion, so equal values compare equal however they
 * were typed.
 */
export function offerEdit(
  baseline: OfferSummary,
  values: OfferFormValues,
): OfferEdit {
  const before = toOfferInput(offerValues(baseline));
  const after = toOfferInput(values);
  const changed = (field: keyof OfferTermsInput) =>
    JSON.stringify(before[field]) !== JSON.stringify(after[field]);
  return {
    revision: baseline.revision,
    ...(changed('name') ? { name: after.name } : {}),
    ...(changed('issuerName') ? { issuerName: after.issuerName } : {}),
    ...(changed('maturityDate') ? { maturityDate: after.maturityDate } : {}),
    ...(changed('redemptionTerms')
      ? { redemptionTerms: after.redemptionTerms }
      : {}),
    ...(changed('remunerationTerms')
      ? { remunerationTerms: after.remunerationTerms }
      : {}),
  };
}

/**
 * Whether saving would change what a calculation reads (maturity,
 * remuneration). Values not yet valid count as a change: only the rate and
 * dates fail to convert, and both are terms.
 */
export function changesOfferTerms(
  baseline: OfferSummary,
  values: OfferFormValues,
): boolean {
  try {
    const edit = offerEdit(baseline, values);
    return 'maturityDate' in edit || 'remunerationTerms' in edit;
  } catch {
    return true;
  }
}
