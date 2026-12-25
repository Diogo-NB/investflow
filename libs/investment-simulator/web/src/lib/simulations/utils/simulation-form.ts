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
  offerEdit,
  offerTermFields,
  refineOfferTerms,
  requiredDate,
  validatedDecimal,
  type OfferFormValues,
} from '../../offers/utils/offer-form';
import type { OfferSummary } from '../../offers/models/offer.types';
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
  SimulationWorkspace,
} from '../models/simulation.types';

/**
 * What the user edits. Amounts and rates keep the typed Brazilian text; dates
 * are ISO calendar strings (or the raw text while a typed date is invalid).
 */
export interface SimulationFormValues {
  // The offer the terms came from: a followed catalog offer, the simulation's
  // own offer, or blank for terms typed from scratch. Terms that differ from
  // it are saved as the simulation's own before the simulation.
  offerId: string;
  offerName: string;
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
      offerName: z.string().max(100, 'Use até 100 caracteres.'),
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
    name: values.offerName,
    titleType: values.titleType,
    issuerName: values.issuerName,
    remunerationKind: values.remunerationKind,
    rate: values.rate,
    maturityDate: values.maturityDate,
    redemptionKind: values.redemptionKind,
  };
}

/**
 * Whether the terms differ from the offer they came from, or have none. The
 * apelido is the offer's and never changes in a simulation; the issuer changes
 * only where no offer is behind the terms.
 */
export function changesOfferTerms(
  offer: OfferSummary | undefined,
  values: SimulationFormValues,
): boolean {
  if (!offer) return true;
  if (values.titleType !== offer.titleType) return true;
  // Values not yet valid differ: only the rate and dates fail to convert.
  try {
    const edit = offerEdit(offer, offerFormValues(values));
    return Object.keys(edit).some(
      (field) => field !== 'revision' && field !== 'name',
    );
  } catch {
    return true;
  }
}

/** Converts validated values with a chosen offer into the create or edit payload. */
export function toSimulationInput(
  values: SimulationFormValues,
): SimulationInput {
  return {
    offerId: values.offerId,
    investment: {
      principal: validatedDecimal(values.principal),
      investmentDate: values.investmentDate,
      forecastId: values.forecastId || null,
    },
  };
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

export function blankSimulationValues(
  today: string,
  options: SimulationOptions,
): SimulationFormValues {
  return {
    offerId: '',
    offerName: '',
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
  { offer, simulation, forecast }: SimulationWorkspace,
  remunerations: readonly RemunerationOption[],
): SimulationFormValues {
  const { investment } = simulation;
  return {
    offerId: offer.id,
    principal: toBrazilianInput(investment.principal),
    investmentDate: investment.investmentDate,
    ...offerTermValues(offer),
    forecastId: forecastIdFor({
      kind: offer.remunerationTerms.kind,
      chosen: forecast,
      remunerations,
    }),
  };
}

/**
 * A duplicate starts from the same choices but never shares the original's
 * own terms: it follows their base, so saving gives it its own copy.
 */
export function duplicateValues(
  workspace: SimulationWorkspace,
  remunerations: readonly RemunerationOption[],
): SimulationFormValues {
  const values = simulationValues(workspace, remunerations);
  const { offer } = workspace;
  if (offer.scope !== 'SIMULATION') return values;
  const base = offer.basedOn && !offer.basedOn.deleted ? offer.basedOn : null;
  return { ...values, offerId: base?.id ?? '' };
}

/** The term fields an offer fills; the investment itself is kept. */
export function offerTermValues(
  offer: OfferSummary,
): Pick<
  SimulationFormValues,
  | 'offerName'
  | 'titleType'
  | 'issuerName'
  | 'remunerationKind'
  | 'rate'
  | 'maturityDate'
  | 'redemptionKind'
> {
  return {
    offerName: offer.name ?? '',
    titleType: offer.titleType,
    issuerName: offer.issuerName ?? '',
    remunerationKind: offer.remunerationTerms.kind,
    rate: toBrazilianInput(shiftDecimal(offer.remunerationTerms.rate, 2)),
    maturityDate: offer.maturityDate,
    redemptionKind: offer.redemptionTerms.kind,
  };
}
