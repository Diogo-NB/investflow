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
  type OfferTermValues,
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
  // The simulation being edited.
  readonly workspace?: SimulationWorkspace;
  // The simulation a new one starts from.
  readonly template?: SimulationWorkspace;
}

export function useSimulationForm({
  initialValues,
  options,
  workspace,
  template,
}: SimulationFormOptions) {
  const { offers, remunerations, titleTypes } = options;
  const source = workspace ?? template;
  const [savedValues, setSavedValues] = useState(initialValues);
  // The terms last read of the offer followed, which outlive its deletion;
  // undefined once the user's own replace them.
  const [followedTerms, setFollowedTerms] = useState(() =>
    latestTerms(initialValues.offerId),
  );

  function latestTerms(offerId: string): OfferTermValues | undefined {
    const terms =
      offers.find(({ id }) => id === offerId) ??
      (source?.offer?.id === offerId ? source.terms : undefined);
    return terms && offerTermValues(terms);
  }

  function resolve(
    raw: SimulationFormValues,
    followed: OfferTermValues | undefined,
  ) {
    const offer = offers.find(({ id }) => id === raw.offerId);
    if (!followed) return { values: raw, offer, followsOffer: false };
    const index =
      remunerationOption(remunerations, raw.remunerationKind)?.index ?? null;
    return {
      values: {
        ...raw,
        // Equal terms keep the text being typed: "105,0" is on its way to
        // "105,05".
        ...(haveSameTerms(followed, raw) ? {} : followed),
        forecastId: forecastIdFor({
          kind: followed.remunerationKind,
          chosen: index && { id: raw.forecastId, index },
          remunerations,
        }),
      },
      offer,
      followsOffer: offer !== undefined,
    };
  }

  const validate = zodResolver(simulationFormSchema(options));
  const form = useForm<SimulationFormValues>({
    resolver: (raw, context, settings) =>
      validate(resolve(raw, followedTerms).values, context, settings),
    defaultValues: initialValues,
    mode: 'onTouched',
  });

  // The editor derives its hints from every value, so it follows each change.
  const watched = useWatch({ control: form.control });
  // Every field is registered with a default, so the watched values are complete.
  const raw = { ...initialValues, ...watched };
  const latest = latestTerms(raw.offerId);
  if (followedTerms && latest && !haveSameTerms(followedTerms, latest)) {
    setFollowedTerms(latest);
  }
  const {
    values,
    offer,
    followsOffer: isFollowing,
  } = resolve(raw, followedTerms);
  const remuneration = remunerationOption(
    remunerations,
    values.remunerationKind,
  );
  const index = remuneration?.index ?? null;
  const forecastOptions = remuneration?.forecasts ?? [];
  const isOwnTerms = workspace?.offer === null && values.offerId === '';
  const baseline = resolve(savedValues, latestTerms(savedValues.offerId));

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
    const offered = offer && offerTermValues(offer);
    setFollowedTerms(
      offered && haveSameTerms(offered, edited) ? offered : undefined,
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
    // The issuer cannot be typed while an offer is chosen: it is always the
    // offer's, also after a title with an issuer of its own.
    const { issuerName } = offer
      ? termsForTitleType(offerTermValues(offer), next, titleTypes)
      : terms;
    changeTerms({
      ...terms,
      issuerName,
      forecastId: forecastIdOfKind(terms.remunerationKind),
    });
  }

  /** Follows the offer: its terms replace the typed ones; the investment stays. */
  function chooseOffer(chosen: OfferSummary) {
    const terms = offerTermValues(chosen);
    setFollowedTerms(terms);
    setValues({
      ...values,
      offerId: chosen.id,
      ...terms,
      forecastId: forecastIdOfKind(terms.remunerationKind),
    });
  }

  function changeForecast(forecastId: string) {
    setValues({ ...values, forecastId });
  }

  function reset(saved: SimulationFormValues) {
    setSavedValues(saved);
    setFollowedTerms(latestTerms(saved.offerId));
    form.reset(saved);
  }

  /** The offer own terms are saved as based on. */
  function baseOfferId(offerId: string): string | null {
    // Only the simulation that followed a deleted offer can keep it.
    if (offerId) {
      return offer || workspace?.offer?.id === offerId ? offerId : null;
    }
    if (workspace) return workspace.basedOnOffer?.id ?? null;
    const base = template?.basedOnOffer;
    return base && !base.deleted ? base.id : null;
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
        basedOnOfferId: baseOfferId(submitted.offerId),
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
