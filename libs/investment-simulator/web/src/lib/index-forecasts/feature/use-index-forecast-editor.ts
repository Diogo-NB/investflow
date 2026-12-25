import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useMarketCurve } from '../../curves/feature/use-market-curve';
import { ApiError } from '../../http/api-error';
import type { EconomicIndex } from '../../offers/models/offer-terms';
import { useApiFetch } from '../../routes/investment-simulator-deps';
import { simulationKeys } from '../../simulations/api/simulation-api';
import { useLinkedSimulations } from '../../simulations/feature/use-linked-simulations';
import {
  createIndexForecast,
  editIndexForecast,
  indexForecastDetailQuery,
  indexForecastKeys,
} from '../api/index-forecast-api';
import type { IndexForecastDetail } from '../models/index-forecast.types';
import {
  blankSteps,
  marketSteps,
  parseForecastIndex,
  toIndexForecastInput,
  indexForecastEdit,
  indexForecastValues,
  type IndexForecastFormValues,
} from '../utils/index-forecast-form';

export interface IndexForecastSaveProblem {
  readonly message: string;
  // The forecast changed elsewhere; reloading shows the saved version.
  readonly conflict: boolean;
}

function describeProblem(error: unknown): IndexForecastSaveProblem {
  if (!(error instanceof ApiError)) {
    return {
      message:
        'Não foi possível concluir. Verifique sua conexão e tente novamente.',
      conflict: false,
    };
  }
  return {
    message:
      error.userMessage ?? 'Não foi possível concluir agora. Tente novamente.',
    conflict: error.code === 'INDEX_FORECAST_REVISION_CONFLICT',
  };
}

export interface IndexForecastEditorStart {
  readonly index: EconomicIndex;
  // Null for a new forecast.
  readonly forecast: IndexForecastDetail | null;
  readonly initialValues: IndexForecastFormValues;
  // The survey the first rows came from; null when they came from elsewhere.
  readonly surveyDate: string | null;
  readonly publishedThrough: string;
  readonly lastPublishedValue: string | null;
}

export type IndexForecastEditorSetup =
  | { readonly status: 'loading' }
  // A new forecast is always of an index chosen before.
  | { readonly status: 'index-missing' }
  | { readonly status: 'missing' }
  | { readonly status: 'error'; readonly retrying: boolean }
  | {
      readonly status: 'ready';
      readonly start: IndexForecastEditorStart;
      readonly loadGeneration: number;
    };

export function useIndexForecastEditor(forecastId: string | undefined) {
  const fetchFn = useApiFetch();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const newIndex =
    forecastId === undefined ? parseForecastIndex(searchParams) : null;
  const detail = useQuery({
    ...indexForecastDetailQuery(fetchFn, forecastId ?? ''),
    enabled: forecastId !== undefined,
  });
  const market = useMarketCurve(newIndex ?? undefined);
  const simulations = useLinkedSimulations({ forecastId });
  // Bumped after a reload so the editor restarts from the version read.
  const [loadGeneration, setLoadGeneration] = useState(0);

  // Both run their follow-up while still pending, so the unsaved-changes
  // guard lets the navigation through. Only steps that cannot fail belong
  // there: a failure would report the saved forecast as unsaved.
  const create = useMutation({
    retry: 0,
    mutationFn: ({
      index,
      values,
    }: {
      readonly index: EconomicIndex;
      readonly values: IndexForecastFormValues;
    }) => createIndexForecast(fetchFn, toIndexForecastInput(index, values)),
    onSuccess: async ({ forecastId: createdId }) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: indexForecastKeys.lists(),
        }),
        // The new forecast joins the simulation form's options.
        queryClient.invalidateQueries({ queryKey: simulationKeys.options() }),
      ]);
      navigate(`/previsoes/${createdId}`, { replace: true });
    },
  });
  const edit = useMutation({
    retry: 0,
    mutationFn: ({
      baseline,
      values,
    }: {
      readonly baseline: IndexForecastDetail;
      readonly values: IndexForecastFormValues;
    }) =>
      editIndexForecast(
        fetchFn,
        baseline.id,
        indexForecastEdit(baseline, values),
      ),
    onSuccess: async (_, { baseline }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: indexForecastKeys.all }),
        // Simulations show its name, and those on it are outdated.
        queryClient.invalidateQueries({ queryKey: simulationKeys.all }),
      ]);
      navigate(`/previsoes/${baseline.id}`);
    },
  });
  const mutation = forecastId === undefined ? create : edit;

  // Rendered pending state lags a double click; this guard does not.
  const saving = useRef(false);
  const settle = {
    onSettled: () => {
      saving.current = false;
    },
  };

  const setup = ((): IndexForecastEditorSetup => {
    if (forecastId === undefined) {
      if (newIndex === null) return { status: 'index-missing' };
      if (market.state.status !== 'ready') return market.state;
      const { curve } = market.state;
      const last = curve.intervals.at(-1);
      if (!last) return { status: 'error', retrying: false };
      const fromMarket = marketSteps(curve);
      const startsFromMarket = fromMarket.length > 0;
      return {
        status: 'ready',
        start: {
          index: newIndex,
          forecast: null,
          initialValues: {
            name: '',
            steps: startsFromMarket
              ? fromMarket
              : blankSteps(newIndex, last.endDate),
          },
          surveyDate: startsFromMarket
            ? (curve.forecast?.surveyDate ?? null)
            : null,
          publishedThrough: last.endDate,
          lastPublishedValue: last.value,
        },
        loadGeneration,
      };
    }
    if (detail.data) {
      const { index, valuesUsed } = detail.data;
      return {
        status: 'ready',
        start: {
          index,
          forecast: detail.data,
          initialValues: indexForecastValues(detail.data),
          surveyDate: null,
          publishedThrough: valuesUsed.publishedThrough,
          lastPublishedValue: valuesUsed.published.at(-1)?.value ?? null,
        },
        loadGeneration,
      };
    }
    if (detail.isError) {
      return detail.error instanceof ApiError && detail.error.status === 404
        ? { status: 'missing' }
        : { status: 'error', retrying: detail.isFetching };
    }
    return { status: 'loading' };
  })();

  return {
    setup,
    retrySetup: () =>
      forecastId === undefined ? market.retry() : void detail.refetch(),
    simulations: simulations.state,
    save: {
      create: (index: EconomicIndex, values: IndexForecastFormValues) => {
        if (saving.current) return;
        saving.current = true;
        create.mutate({ index, values }, settle);
      },
      edit: (
        baseline: IndexForecastDetail,
        values: IndexForecastFormValues,
      ) => {
        if (saving.current) return;
        saving.current = true;
        edit.mutate({ baseline, values }, settle);
      },
      pending: mutation.isPending,
      problem:
        !mutation.isPending && mutation.error
          ? describeProblem(mutation.error)
          : null,
      // Loads the version saved elsewhere; the editor restarts from it.
      reload: async () => {
        edit.reset();
        await detail.refetch();
        setLoadGeneration((generation) => generation + 1);
      },
    },
  };
}
