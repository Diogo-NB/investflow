import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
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
import type {
  SimulationOptions,
  SimulationWorkspace,
} from '../models/simulation.types';
import type { SaveProblem } from '../utils/simulation-save-problem';
import {
  haveSameTerms,
  forecastIdFor,
  offerTermValues,
  remunerationOption,
  simulationFormSchema,
  toSimulationInput,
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
  readonly workspace?: SimulationWorkspace;
  readonly basedOnOfferId?: string | null;
}

export function useSimulationForm({
  initialValues,
  options,
  workspace,
  basedOnOfferId = null,
}: SimulationFormOptions) {
  const { offers, remunerations, titleTypes } = options;
  const [selectedTerms, setSelectedTerms] = useState(initialValues);
  const [savedValues, setSavedValues] = useState(initialValues);

  function offerFor(offerId: string): OfferSummary | undefined {
    const listed = offers.find((option) => option.id === offerId);
    const saved = workspace?.offer;
    if (!saved || saved.id !== offerId) return listed;
    if (saved.deleted) return undefined;
    return listed && listed.revision < saved.revision
      ? { ...saved, ...workspace.terms }
      : listed;
  }

  function followsOffer(values: SimulationFormValues) {
    return (
      values.offerId !== '' &&
      haveSameTerms(selectedTerms, values) &&
      offerFor(values.offerId) !== undefined
    );
  }

  function currentValues(
    raw: SimulationFormValues,
    baseline = selectedTerms,
  ): SimulationFormValues {
    const offer = offerFor(raw.offerId);
    if (!offer || !haveSameTerms(baseline, raw)) return raw;
    const index =
      remunerationOption(remunerations, raw.remunerationKind)?.index ?? null;
    return {
      ...raw,
      ...offerTermValues(offer),
      forecastId: forecastIdFor({
        kind: offer.remunerationTerms.kind,
        chosen: index && { id: raw.forecastId, index },
        remunerations,
      }),
    };
  }

  const validate = zodResolver(simulationFormSchema(options));
  const form = useForm<SimulationFormValues>({
    resolver: (raw, context, settings) =>
      validate(currentValues(raw), context, settings),
    defaultValues: initialValues,
    mode: 'onTouched',
  });

  // The editor derives its hints from every value, so it follows each change.
  const watched = useWatch({ control: form.control });
  // Every field is registered with a default, so the watched values are complete.
  const raw = { ...initialValues, ...watched };
  const values = currentValues(raw);
  const remuneration = remunerationOption(
    remunerations,
    values.remunerationKind,
  );
  const index = remuneration?.index ?? null;
  const forecastOptions = remuneration?.forecasts ?? [];
  const isOwnTerms = workspace?.offer === null && values.offerId === '';
  const offer = offerFor(values.offerId);
  const isFollowing = followsOffer(raw);

  const baseline = currentValues(savedValues, savedValues);

  function setValues(next: Partial<SimulationFormValues>) {
    const changed = (
      Object.keys(next) as (keyof SimulationFormValues)[]
    ).filter((field) => raw[field] !== next[field]);
    for (const field of changed) {
      const value = next[field];
      if (value !== undefined) form.setValue(field, value, EDIT);
    }
    if (changed.length > 0) form.clearErrors(changed);
  }

  // The form's forecast is always of the index its terms pay.
  const forecastIdOfKind = (kind: RemunerationKind) =>
    forecastIdFor({
      kind,
      chosen: index && { id: values.forecastId, index },
      remunerations,
    });

  function changeTerms(next: Partial<SimulationFormValues>) {
    const edited = { ...values, ...next };
    if (offer && haveSameTerms(offerTermValues(offer), edited)) {
      setSelectedTerms(edited);
    } else if (isFollowing) {
      setSelectedTerms(values);
    }
    setValues(edited);
  }

  /** A new kind changes the rate's unit, so the rate starts over. */
  function changeKind(next: RemunerationKind) {
    changeTerms({
      remunerationKind: next,
      rate: '',
      forecastId: forecastIdOfKind(next),
    });
  }

  /** Terms the new title is not sold with give way to its own. */
  function changeTitleType(next: TitleType) {
    const terms = termsForTitleType(values, next, titleTypes);
    changeTerms({
      ...terms,
      forecastId: forecastIdOfKind(terms.remunerationKind),
    });
  }

  /** Follows the offer: its terms replace the typed ones; the investment stays. */
  function chooseOffer(chosen: OfferSummary) {
    const next = {
      ...values,
      offerId: chosen.id,
      ...offerTermValues(chosen),
      forecastId: forecastIdOfKind(chosen.remunerationTerms.kind),
    };
    setSelectedTerms(next);
    setValues(next);
  }

  function changeForecast(forecastId: string) {
    if (isFollowing) setSelectedTerms(values);
    setValues({ ...values, forecastId });
  }

  function reset(saved: SimulationFormValues) {
    setSavedValues(saved);
    setSelectedTerms(saved);
    form.reset(saved);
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
    isDirty:
      values.offerId !== baseline.offerId ||
      values.principal !== baseline.principal ||
      values.investmentDate !== baseline.investmentDate ||
      values.forecastId !== baseline.forecastId ||
      (offer !== undefined && !isFollowing) ||
      !haveSameTerms(baseline, values),
    // The offer the terms came from: a catalog offer or the simulation's own;
    // undefined for terms typed from scratch or a deleted offer.
    offer,
    // The terms are the saved simulation's own, edited in place on save.
    isOwnTerms,
    // Saving would store terms that differ from the offer they came from.
    termsChanged: isOwnTerms
      ? !haveSameTerms(selectedTerms, values)
      : !isFollowing,
    toInput: (submitted: SimulationFormValues) =>
      toSimulationInput({
        values: submitted,
        followsOffer: isFollowing,
        basedOnOfferId:
          submitted.offerId || workspace?.basedOnOffer?.id || basedOnOfferId,
      }),
    title: titleTypeOption(titleTypes, values.titleType),
    index,
    forecastOptions,
    // Null for a fixed rate.
    publishedCoverage: remuneration?.publishedCoverage ?? null,
    changeKind,
    changeTerms,
    changeForecast,
    reset,
    changeTitleType,
    chooseOffer,
    showProblem,
  };
}
