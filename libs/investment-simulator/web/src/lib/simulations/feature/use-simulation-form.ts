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
  forecastIdFor,
  offerTermValues,
  remunerationOption,
  simulationFormSchema,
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
  const index = remuneration?.index ?? null;
  const forecastOptions = remuneration?.forecasts ?? [];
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

  // The form's forecast is always of the index its terms pay.
  const forecastIdOfKind = (kind: RemunerationKind) =>
    forecastIdFor({
      kind,
      chosen: index && { id: values.forecastId, index },
      remunerations,
    });

  /** A new kind changes the rate's unit, so the rate starts over. */
  function changeKind(next: RemunerationKind) {
    setValues({
      remunerationKind: next,
      rate: '',
      forecastId: forecastIdOfKind(next),
    });
  }

  /** Terms the new title is not sold with give way to its own. */
  function changeTitleType(next: TitleType) {
    const terms = termsForTitleType(values, next, titleTypes);
    setValues({
      ...terms,
      forecastId: forecastIdOfKind(terms.remunerationKind),
    });
  }

  /** Follows the offer: its terms replace the typed ones; the investment stays. */
  function chooseOffer(chosen: OfferSummary) {
    setValues({
      offerId: chosen.id,
      ...offerTermValues(chosen),
      forecastId: forecastIdOfKind(chosen.remunerationTerms.kind),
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
    index,
    forecastOptions,
    // Null for a fixed rate.
    publishedCoverage: remuneration?.publishedCoverage ?? null,
    changeKind,
    changeTitleType,
    chooseOffer,
    showProblem,
  };
}
