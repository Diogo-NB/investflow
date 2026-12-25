import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { formatIndexValue } from '../../index-values/models/index-value-terms';
import type { EconomicIndex } from '../../offers/models/offer-terms';
import { useApiFetch } from '../../routes/investment-simulator-deps';
import { EmptyState } from '../../ui/empty-state';
import { IndexIcon, PlusIcon } from '../../ui/icons';
import { ListSkeleton } from '../../ui/list-skeleton';
import { secondaryButton, surface } from '../../ui/styles';
import { indexForecastListQuery } from '../api/index-forecast-api';
import {
  newIndexForecastPath,
  stepCountText,
  stepStartText,
} from '../utils/index-forecast-form';

/** The user's forecasts of one index, on the index's page. */
export function IndexUserForecasts({
  index,
}: {
  readonly index: EconomicIndex;
}) {
  const fetchFn = useApiFetch();
  const list = useQuery(indexForecastListQuery(fetchFn, index));
  const forecasts = list.data?.filter(({ origin }) => origin === 'OWN');
  return (
    <section aria-labelledby="forecasts-title" className="grid gap-3">
      <h2
        id="forecasts-title"
        className="m-0 flex items-center gap-2 text-lg font-semibold"
      >
        <IndexIcon className="size-5 shrink-0 text-accent" />
        Minhas previsões
      </h2>
      <div className={surface}>
        {forecasts ? (
          forecasts.length === 0 ? (
            <EmptyState icon={IndexIcon}>
              <p className="m-0 text-muted">
                Espera algo diferente do Focus? Escreva sua previsão e simule
                com ela. Os valores já publicados vêm do app.
              </p>
              <Link
                to={newIndexForecastPath(index)}
                className={secondaryButton}
              >
                <PlusIcon className="size-4 shrink-0" />
                Nova previsão
              </Link>
            </EmptyState>
          ) : (
            <ul className="m-0 grid list-none p-0 motion-safe:animate-fade-in">
              {forecasts.map(({ id, name, lastStep, stepCount }) => (
                <li key={id} className="border-b border-border last:border-b-0">
                  <Link
                    to={`/previsoes/${id}`}
                    className="group flex flex-wrap items-center justify-between gap-x-4 gap-y-1 p-4 text-fg no-underline transition-colors duration-150 hover:bg-accent-soft"
                  >
                    <span className="font-medium text-accent group-hover:underline">
                      {name}
                    </span>
                    <span className="text-sm text-muted tabular-nums">
                      {lastStep &&
                        `${formatIndexValue(index, lastStep.value)} ${stepStartText(index, lastStep.startDate)} · `}
                      {stepCountText(stepCount)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )
        ) : list.isError ? (
          <div role="alert" className="grid justify-items-start gap-4 p-6">
            <p className="m-0">Não foi possível carregar suas previsões.</p>
            <button
              type="button"
              className={secondaryButton}
              disabled={list.isFetching}
              onClick={() => void list.refetch()}
            >
              {list.isFetching ? 'Tentando…' : 'Tentar novamente'}
            </button>
          </div>
        ) : (
          <ListSkeleton label="Carregando previsões…" />
        )}
      </div>
    </section>
  );
}
