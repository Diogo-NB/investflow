import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import type {
  RemunerationKind,
  TitleType,
} from '../../offers/models/offer-terms';
import type { OfferSummary } from '../../offers/models/offer.types';
import {
  termsForTitleType,
  titleTypeOption,
} from '../../offers/utils/title-type-terms';
import type { SimulationOptions } from '../models/simulation.types';
import type { SaveProblem } from '../utils/simulation-save-problem';
import {
  changesOfferTerms,
  defaultIndexValues,
  offerTermValues,
  remunerationOption,
  simulationFormSchema,
  startsBeforeCurve,
  type SimulationFormValues,
} from '../utils/simulation-form';

const EDIT = { shouldDirty: true, shouldValidate: false } as const;

interface SimulationFormOptions {
  readonly initialValues: SimulationFormValues;
  // Its offers are those of the catalog the user can choose.
  readonly options: Pick<
    SimulationOptions,
    'offers' | 'remunerations' | 'titleTypes'
  >;
  // The offer holding the saved simulation's own terms; null otherwise.
  readonly ownTermsOffer?: OfferSummary | null;
}

export function useSimulationForm({
  initialValues,
  options,
  ownTermsOffer = null,
}: SimulationFormOptions) {
  const { offers, remunerations, titleTypes } = options;
  const form = useForm<SimulationFormValues>({
    resolver: zodResolver(simulationFormSchema(options)),
    defaultValues: initialValues,
    mode: 'onTouched',
  });

  // The editor derives its hints from every value, so it follows each change.
  const watched = useWatch({ control: form.control });
  // Every field is registered with a default, so the watched values are complete.
  const values: SimulationFormValues = { ...initialValues, ...watched };
  const remuneration = remunerationOption(
    remunerations,
    values.remunerationKind,
  );
  const curveOptions = remuneration?.curves ?? [];
  const userForecastOptions = remuneration?.userForecasts ?? [];
  // A forecast of the user's follows the values the market's curve has.
  const publishedCurve = curveOptions.find((option) => option.followsMarket);
  const curve = values.userForecastId
    ? publishedCurve
    : curveOptions.find((option) => option.id === values.curveId);
  const isOwnTerms =
    ownTermsOffer !== null && values.offerId === ownTermsOffer.id;
  const offer: OfferSummary | undefined = isOwnTerms
    ? (ownTermsOffer ?? undefined)
    : offers.find((option) => option.id === values.offerId);

  function setValues(next: Partial<SimulationFormValues>) {
    for (const [field, value] of Object.entries(next)) {
      form.setValue(field as keyof SimulationFormValues, value, EDIT);
    }
    form.clearErrors(Object.keys(next) as (keyof SimulationFormValues)[]);
  }

  /** A new kind changes the rate's unit, so the rate and the forecast start over. */
  function changeKind(next: RemunerationKind) {
    setValues({
      remunerationKind: next,
      rate: '',
      ...defaultIndexValues(next, remunerations),
    });
  }

  /** Terms the new title is not sold with give way to its own. */
  function changeTitleType(next: TitleType) {
    const terms = termsForTitleType(values, next, titleTypes);
    setValues({
      ...terms,
      ...(terms.remunerationKind === values.remunerationKind
        ? {}
        : defaultIndexValues(terms.remunerationKind, remunerations)),
    });
  }

  /** The ids are unique, so the one field that shows both takes either. */
  function chooseIndexValues(id: string) {
    const isForecast = userForecastOptions.some((option) => option.id === id);
    setValues({
      curveId: isForecast ? '' : id,
      userForecastId: isForecast ? id : '',
    });
  }

  /** Follows the offer: its terms replace the typed ones; the investment stays. */
  function chooseOffer(chosen: OfferSummary) {
    setValues({
      offerId: chosen.id,
      ...offerTermValues(
        chosen,
        {
          curveId: form.getValues('curveId'),
          userForecastId: form.getValues('userForecastId'),
        },
        remunerations,
      ),
    });
  }

  function showProblem(problem: SaveProblem) {
    if (!problem.field) return;
    form.setError(
      problem.field,
      { type: 'server', message: problem.message },
      { shouldFocus: true },
    );
  }

  return {
    form,
    values,
    // The offer the terms came from: a catalog offer or the simulation's own;
    // undefined for terms typed from scratch or a deleted offer.
    offer,
    // The terms are the saved simulation's own, edited in place on save.
    isOwnTerms,
    // Saving would store terms that differ from the offer they came from.
    termsChanged: changesOfferTerms(offer, values),
    title: titleTypeOption(titleTypes, values.titleType),
    index: remuneration?.index ?? null,
    curveOptions,
    userForecastOptions,
    // The curve chosen, or the one whose published values a forecast follows.
    curve,
    // Curve dates that may not cover the period; the API has the final word.
    startsBeforeCurve: startsBeforeCurve(values.investmentDate, curve),
    changeKind,
    changeTitleType,
    chooseIndexValues,
    chooseOffer,
    showProblem,
  };
}
