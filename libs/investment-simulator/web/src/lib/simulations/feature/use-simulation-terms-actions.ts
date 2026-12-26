import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { ApiError } from '../../http/api-error';
import { createOffer, editOffer, offerKeys } from '../../offers/api/offer-api';
import {
  offerTermsLabel,
  type RemunerationKind,
} from '../../offers/models/offer-terms';
import { useApiFetch, useToasts } from '../../routes/investment-simulator-deps';
import { editSimulation, simulationKeys } from '../api/simulation-api';
import type { OfferSummary } from '../../offers/models/offer.types';
import type {
  SimulationOptions,
  SimulationWorkspace,
} from '../models/simulation.types';
import {
  forecastIdFor,
  haveSameTerms,
  offerTermValues,
} from '../utils/simulation-form';

interface TermsActionsOptions {
  readonly workspace: SimulationWorkspace;
  readonly options: SimulationOptions;
  // The revision the simulation's next edit must send.
  readonly revision: number;
  // Restarts the editor from the saved version once an action is done.
  readonly onDone: () => Promise<void>;
}

function failureMessage(error: unknown): string {
  return error instanceof ApiError && error.userMessage
    ? error.userMessage
    : 'Não foi possível concluir. Verifique sua conexão e tente novamente.';
}

// What a simulation with its own terms can do with them. Each action works on
// the saved terms, so the screen offers them only without unsaved edits.
export function useSimulationTermsActions({
  workspace,
  options,
  revision,
  onDone,
}: TermsActionsOptions) {
  const fetchFn = useApiFetch();
  const queryClient = useQueryClient();
  const toasts = useToasts();
  const { offer, terms, basedOnOffer, simulation, forecast } = workspace;
  const [created, setCreated] = useState<{
    id: string;
    terms: typeof terms;
  } | null>(null);
  const isOwnTerms = offer === null;
  const termsMatch =
    created &&
    haveSameTerms(offerTermValues(created.terms), offerTermValues(terms));
  if (created && (!isOwnTerms || !termsMatch)) setCreated(null);

  // The options and the workspace are read apart, so either may have the newer offer.
  const listedBase = options.offers.find(({ id }) => id === basedOnOffer?.id);
  const base =
    isOwnTerms && basedOnOffer && !basedOnOffer.deleted && listedBase
      ? listedBase.revision < basedOnOffer.revision
        ? basedOnOffer
        : listedBase
      : undefined;

  const refreshOffers = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: simulationKeys.all }),
      queryClient.invalidateQueries({ queryKey: offerKeys.all }),
    ]);

  const follow = (target: { id: string; kind: RemunerationKind }) =>
    editSimulation(fetchFn, simulation.id, {
      offerId: target.id,
      investment: {
        ...simulation.investment,
        forecastId:
          forecastIdFor({
            kind: target.kind,
            chosen: forecast?.deleted ? null : forecast,
            remunerations: options.remunerations,
          }) || null,
      },
      revision,
    });

  const followOffer = useMutation({
    retry: 0,
    mutationFn: follow,
    onSuccess: async () => {
      await refreshOffers();
      await onDone();
    },
  });

  const applyToOffer = useMutation({
    retry: 0,
    mutationFn: ({ id, revision }: OfferSummary) =>
      editOffer(fetchFn, id, {
        revision,
        titleType: terms.titleType,
        maturityDate: terms.maturityDate,
        redemptionTerms: terms.redemptionTerms,
        remunerationTerms: terms.remunerationTerms,
      }),
    onSuccess: refreshOffers,
  });

  const saveAsOffer = useMutation({
    retry: 0,
    mutationFn: () =>
      createOffer(fetchFn, { ...terms, name: basedOnOffer?.name ?? null }),
    onSuccess: async ({ offerId }) => {
      setCreated({ id: offerId, terms });
      toasts.add({
        title: `Oferta ${offerTermsLabel(terms)} salva em Minhas`,
        data: { link: { to: `/ofertas/${offerId}`, label: 'Ver oferta' } },
      });
      await refreshOffers();
    },
    onError: (error) =>
      toasts.add({
        type: 'error',
        title: 'Não foi possível salvar como oferta',
        description: failureMessage(error),
      }),
  });

  // Rendered pending state lags a double click; this guard does not.
  const running = useRef(false);
  const once =
    <T>(run: (input: T) => Promise<unknown>) =>
    (input: T) => {
      if (running.current) return;
      running.current = true;
      void run(input)
        .catch(() => undefined)
        .finally(() => {
          running.current = false;
        });
    };

  const pending =
    followOffer.isPending || applyToOffer.isPending || saveAsOffer.isPending;
  const followError = followOffer.error
    ? failureMessage(followOffer.error)
    : null;

  return {
    base,
    canApply: base?.origin === 'OWN' && base.titleType === terms.titleType,
    pending,
    returnToOffer: {
      run: once((target: OfferSummary) =>
        followOffer.mutateAsync({
          id: target.id,
          kind: target.remunerationTerms.kind,
        }),
      ),
      failed: followError,
      reset: followOffer.reset,
    },
    applyToOffer: {
      run: once(
        async ({
          target,
          onApplied,
        }: {
          target: OfferSummary;
          onApplied: () => void;
        }) => {
          await applyToOffer.mutateAsync(target);
          onApplied();
        },
      ),
      failed: applyToOffer.error ? failureMessage(applyToOffer.error) : null,
      reset: applyToOffer.reset,
    },
    savedOffer:
      isOwnTerms && termsMatch && created
        ? {
            follow: once(() => {
              const listed = options.offers.find(({ id }) => id === created.id);
              return followOffer.mutateAsync({
                id: created.id,
                kind:
                  listed?.remunerationTerms.kind ??
                  created.terms.remunerationTerms.kind,
              });
            }),
            failed: followError,
          }
        : null,
    saveAsOffer: once(() => saveAsOffer.mutateAsync()),
  };
}
