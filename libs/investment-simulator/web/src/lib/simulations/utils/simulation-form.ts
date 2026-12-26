import { z } from 'zod';
import { isIsoDate } from '../../dates/calendar-date';
import {
  fitsDecimalStorage,
  parseBrazilianDecimal,
  shiftDecimal,
  toBrazilianInput,
} from '../../decimals/decimal-string';
import {
  decimalText,
  isPositiveOrUnreadable,
  toOfferInput,
  offerTermFields,
  refineOfferTerms,
  requiredDate,
  validatedDecimal,
  type OfferFormValues,
} from '../../offers/utils/offer-form';
import type {
  EconomicIndex,
  RedemptionKind,
  RemunerationKind,
  TitleType,
} from '../../offers/models/offer-terms';
import type {
  ForecastOption,
  RemunerationOption,
  SimulationInput,
  SimulationOptions,
  SimulationTitleTerms,
  SimulationWorkspace,
} from '../models/simulation.types';

/**
 * What the user edits. Amounts and rates keep the typed Brazilian text; dates
 * are ISO calendar strings (or the raw text while a typed date is invalid).
 */
export interface SimulationFormValues {
  offerId: string;
  principal: string;
  investmentDate: string;
  titleType: TitleType;
  // Blank when the terms have no issuer.
  issuerName: string;
  remunerationKind: RemunerationKind;
  // Percentage in the kind's unit: "110" (% do CDI) or "12,5" (% a.a.).
  rate: string;
  maturityDate: string;
  redemptionKind: RedemptionKind;
  // Of the index's values; blank for a fixed rate.
  forecastId: string;
}

export type OfferTermValues = Pick<
  SimulationFormValues,
  | 'titleType'
  | 'issuerName'
  | 'remunerationKind'
  | 'rate'
  | 'maturityDate'
  | 'redemptionKind'
>;

export type SimulationField = keyof SimulationFormValues;

/** The remuneration option of a kind; every kind is listed by the API. */
export function remunerationOption(
  remunerations: readonly RemunerationOption[],
  kind: RemunerationKind,
): RemunerationOption | undefined {
  return remunerations.find((option) => option.kind === kind);
}

export const DELETED_FORECAST_MESSAGE = 'Sem previsão, escolha outra.';

export function simulationFormSchema({
  remunerations,
  titleTypes,
}: Pick<SimulationOptions, 'remunerations' | 'titleTypes'>) {
  return z
    .object({
      offerId: z.string(),
      principal: decimalText('Informe o valor aplicado.')
        .refine(
          isPositiveOrUnreadable,
          'O valor aplicado deve ser maior que zero.',
        )
        .refine((value) => {
          const decimal = parseBrazilianDecimal(value);
          return decimal === null || fitsDecimalStorage(decimal);
        }, 'Valor grande demais.'),
      investmentDate: requiredDate,
      ...offerTermFields,
      forecastId: z.string(),
    })
    .superRefine((values, context) => {
      refineOfferTerms(values, titleTypes, context);
      const remuneration = remunerationOption(
        remunerations,
        values.remunerationKind,
      );
      if (
        remuneration?.index &&
        !remuneration.forecasts.some(({ id }) => id === values.forecastId)
      ) {
        context.addIssue({
          code: 'custom',
          path: ['forecastId'],
          message: values.forecastId
            ? DELETED_FORECAST_MESSAGE
            : 'Escolha a previsão do índice.',
        });
      }
      if (
        isIsoDate(values.investmentDate) &&
        isIsoDate(values.maturityDate) &&
        values.maturityDate <= values.investmentDate
      ) {
        context.addIssue({
          code: 'custom',
          path: ['maturityDate'],
          message: 'O vencimento deve ser depois da data da aplicação.',
        });
      }
    });
}

/** The edited or new offer's terms, as the offer editor holds them. */
export function offerFormValues(values: SimulationFormValues): OfferFormValues {
  return {
    name: '',
    titleType: values.titleType,
    issuerName: values.issuerName,
    remunerationKind: values.remunerationKind,
    rate: values.rate,
    maturityDate: values.maturityDate,
    redemptionKind: values.redemptionKind,
  };
}

export function ownTermsInput(
  values: SimulationFormValues,
): SimulationTitleTerms {
  const {
    titleType,
    issuerName,
    maturityDate,
    redemptionTerms,
    remunerationTerms,
  } = toOfferInput(offerFormValues(values));
  return {
    titleType,
    issuerName,
    maturityDate,
    redemptionTerms,
    remunerationTerms,
  };
}

export function haveSameTerms(
  first: OfferTermValues,
  second: OfferTermValues,
): boolean {
  return (
    first.titleType === second.titleType &&
    first.issuerName.trim() === second.issuerName.trim() &&
    first.remunerationKind === second.remunerationKind &&
    first.maturityDate === second.maturityDate &&
    first.redemptionKind === second.redemptionKind &&
    parseBrazilianDecimal(first.rate) === parseBrazilianDecimal(second.rate)
  );
}

export function toSimulationInput({
  values,
  followsOffer,
  basedOnOfferId,
}: {
  readonly values: SimulationFormValues;
  readonly followsOffer: boolean;
  readonly basedOnOfferId: string | null;
}): SimulationInput {
  const investment = {
    principal: validatedDecimal(values.principal),
    investmentDate: values.investmentDate,
    forecastId: values.forecastId || null,
  };
  return followsOffer
    ? { investment, offerId: values.offerId }
    : { investment, ownTerms: ownTermsInput(values), basedOnOfferId };
}

/**
 * The forecast a simulation follows with terms of a kind: the chosen one while
 * it is of the index they pay, else the market's; blank for a fixed rate.
 */
export function forecastIdFor({
  kind,
  chosen,
  remunerations,
}: {
  readonly kind: RemunerationKind;
  readonly chosen: {
    readonly id: string;
    readonly index: EconomicIndex;
  } | null;
  readonly remunerations: readonly RemunerationOption[];
}): string {
  const option = remunerationOption(remunerations, kind);
  if (!option?.index) return '';
  if (chosen?.index === option.index) return chosen.id;
  return option.forecasts.find(({ origin }) => origin === 'SYSTEM')?.id ?? '';
}

/**
 * The options agreeing with a saved simulation about its forecast: read before
 * it was created or deleted elsewhere, they miss it or still list it.
 */
export function withSavedForecast(
  options: SimulationOptions,
  forecast: SimulationWorkspace['forecast'],
): SimulationOptions {
  if (!forecast) return options;
  const { id, name, origin, index, deleted } = forecast;
  const agreeing = (forecasts: readonly ForecastOption[]) => {
    if (deleted) return forecasts.filter((option) => option.id !== id);
    if (forecasts.some((option) => option.id === id)) return forecasts;
    return [...forecasts, { id, name, origin, survey: null }];
  };
  return {
    ...options,
    remunerations: options.remunerations.map((option) =>
      option.index === index
        ? { ...option, forecasts: agreeing(option.forecasts) }
        : option,
    ),
  };
}

/**
 * The options agreeing with a saved simulation about the offer it follows: read
 * before it was created, edited, or deleted elsewhere, they miss it, have its
 * older terms, or still list it.
 */
export function withSavedOffer(
  options: SimulationOptions,
  { offer, terms }: Pick<SimulationWorkspace, 'offer' | 'terms'>,
): SimulationOptions {
  if (!offer) return options;
  const { deleted, ...reference } = offer;
  const listed = options.offers.find(({ id }) => id === offer.id);
  if (!deleted && listed && listed.revision >= offer.revision) return options;
  const others = options.offers.filter(({ id }) => id !== offer.id);
  return {
    ...options,
    offers: deleted ? others : [...others, { ...reference, ...terms }],
  };
}

export function blankSimulationValues(
  today: string,
  options: SimulationOptions,
): SimulationFormValues {
  return {
    offerId: '',
    principal: '',
    investmentDate: today,
    titleType: 'CDB',
    issuerName: '',
    remunerationKind: 'CDI_PERCENTAGE',
    rate: '',
    maturityDate: '',
    redemptionKind: 'AT_MATURITY',
    forecastId: forecastIdFor({
      kind: 'CDI_PERCENTAGE',
      chosen: null,
      remunerations: options.remunerations,
    }),
  };
}

/**
 * A saved simulation's choices, also the starting point of a duplicate. A
 * deleted forecast of the offer's index stays, so the form asks for another.
 */
export function simulationValues(
  { offer, terms, simulation, forecast }: SimulationWorkspace,
  remunerations: readonly RemunerationOption[],
): SimulationFormValues {
  const { investment } = simulation;
  return {
    offerId: offer?.id ?? '',
    principal: toBrazilianInput(investment.principal),
    investmentDate: investment.investmentDate,
    ...offerTermValues(terms),
    forecastId: forecastIdFor({
      kind: terms.remunerationTerms.kind,
      chosen: forecast,
      remunerations,
    }),
  };
}

/** The term fields an offer fills; the investment itself is kept. */
export function offerTermValues(terms: SimulationTitleTerms): OfferTermValues {
  return {
    titleType: terms.titleType,
    issuerName: terms.issuerName ?? '',
    remunerationKind: terms.remunerationTerms.kind,
    rate: toBrazilianInput(shiftDecimal(terms.remunerationTerms.rate, 2)),
    maturityDate: terms.maturityDate,
    redemptionKind: terms.redemptionTerms.kind,
  };
}
