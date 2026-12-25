import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import {
  CONVENTION_LABELS,
  formatIndexValue,
  formatIndexDate,
  INDEX_LABELS,
} from '../../index-values/models/index-value-terms';
import { useApiFetch } from '../../routes/investment-simulator-deps';
import { IndexIcon } from '../../ui/icons';
import { ListSkeleton } from '../../ui/list-skeleton';
import { PageLabel } from '../../ui/page-label';
import { PageTitle } from '../../ui/page-title';
import { secondaryButton, surface } from '../../ui/styles';
import { economicIndexListQuery } from '../api/economic-index-api';
import type { EconomicIndexSummary } from '../models/economic-index.types';

function IndexRow({
  summary: { index, coverage, lastValue, marketForecast },
}: {
  readonly summary: EconomicIndexSummary;
}) {
  return (
    <li className="border-b border-border last:border-b-0">
      <Link
        to={index}
        className="group grid gap-2 p-4 text-fg no-underline transition-colors duration-150 hover:bg-accent-soft sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-4"
      >
        <span className="flex items-start gap-3">
          <IndexIcon className="mt-0.5 size-5 shrink-0 text-muted transition-colors duration-150 group-hover:text-accent" />
          <span className="grid gap-1">
            <span className="font-medium text-accent group-hover:underline">
              {INDEX_LABELS[index]}
            </span>
            <span className="text-sm text-muted">
              {CONVENTION_LABELS[index]}
            </span>
          </span>
        </span>
        <span className="grid gap-1 pl-8 tabular-nums sm:pl-0 sm:text-right">
          <span>
            {formatIndexValue(index, lastValue)}{' '}
            <span className="text-sm text-muted">
              em {formatIndexDate(index, coverage.endDate)}
            </span>
          </span>
          <span className="text-sm text-muted">
            Publicado desde {formatIndexDate(index, coverage.startDate)}
            {marketForecast.survey &&
              ` · Focus até ${formatIndexDate(index, marketForecast.survey.endDate)}`}
          </span>
        </span>
      </Link>
    </li>
  );
}

export function IndexListPage() {
  const fetchFn = useApiFetch();
  const indexes = useQuery(economicIndexListQuery(fetchFn));
  return (
    <section aria-labelledby="indexes-title" className="grid gap-6">
      <title>Índices | InvestFlow</title>
      <PageLabel icon={IndexIcon}>Índices</PageLabel>
      <PageTitle
        id="indexes-title"
        icon={IndexIcon}
        subtitle="Os valores publicados pelo Banco Central, o que o mercado espera depois deles e as suas previsões."
      >
        Índices
      </PageTitle>
      <div
        className={`${surface} overflow-hidden`}
        aria-busy={indexes.isPending}
      >
        {indexes.data ? (
          <ul className="m-0 grid list-none p-0 motion-safe:animate-fade-in">
            {indexes.data.map((summary) => (
              <IndexRow key={summary.index} summary={summary} />
            ))}
          </ul>
        ) : indexes.isError ? (
          <div role="alert" className="grid justify-items-start gap-4 p-6">
            <p className="m-0">Não foi possível carregar os índices.</p>
            <button
              type="button"
              className={secondaryButton}
              disabled={indexes.isFetching}
              onClick={() => void indexes.refetch()}
            >
              {indexes.isFetching ? 'Tentando…' : 'Tentar novamente'}
            </button>
          </div>
        ) : (
          <ListSkeleton label="Carregando índices…" />
        )}
      </div>
    </section>
  );
}
