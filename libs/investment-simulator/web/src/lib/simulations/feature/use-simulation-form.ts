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
  const [followsOffer, setFollowsOffer] = useState(
    initialValues.offerId !== '',
  );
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

  function resolve(raw: SimulationFormValues, follows: boolean) {
    const offer = offerFor(raw.offerId);
    if (!offer || !follows) return { values: raw, offer, followsOffer: false };
    const index =
      remunerationOption(remunerations, raw.remunerationKind)?.index ?? null;
    return {
      values: {
        ...raw,
        ...offerTermValues(offer),
        forecastId: forecastIdFor({
          kind: offer.remunerationTerms.kind,
          chosen: index && { id: raw.forecastId, index },
          remunerations,
        }),
      },
      offer,
      followsOffer: true,
    };
  }

  const validate = zodResolver(simulationFormSchema(options));
  const form = useForm<SimulationFormValues>({
    resolver: (raw, context, settings) =>
      validate(resolve(raw, followsOffer).values, context, settings),
    defaultValues: initialValues,
    mode: 'onTouched',
  });

  // The editor derives its hints from every value, so it follows each change.
  const watched = useWatch({ control: form.control });
  // Every field is registered with a default, so the watched values are complete.
  const raw = { ...initialValues, ...watched };
  const {
    values,
    offer,
    followsOffer: isFollowing,
  } = resolve(raw, followsOffer);
  const remuneration = remunerationOption(
    remunerations,
    values.remunerationKind,
  );
  const index = remuneration?.index ?? null;
  const forecastOptions = remuneration?.forecasts ?? [];
  const isOwnTerms = workspace?.offer === null && values.offerId === '';
  const baseline = resolve(savedValues, savedValues.offerId !== '');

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
    setFollowsOffer(
      offer !== undefined && haveSameTerms(offerTermValues(offer), edited),
    );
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
    setFollowsOffer(true);
    setValues(next);
  }

  function changeForecast(forecastId: string) {
    setValues({ ...values, forecastId });
  }

  function reset(saved: SimulationFormValues) {
    setSavedValues(saved);
    setFollowsOffer(saved.offerId !== '');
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
      values.offerId !== baseline.values.offerId ||
      values.principal !== baseline.values.principal ||
      values.investmentDate !== baseline.values.investmentDate ||
      values.forecastId !== baseline.values.forecastId ||
      isFollowing !== baseline.followsOffer ||
      !haveSameTerms(baseline.values, values),
    offer,
    // The terms are the saved simulation's own, edited in place on save.
    isOwnTerms,
    // Saving would store terms that differ from the offer they came from.
    termsChanged: isOwnTerms
      ? !haveSameTerms(savedValues, values)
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
