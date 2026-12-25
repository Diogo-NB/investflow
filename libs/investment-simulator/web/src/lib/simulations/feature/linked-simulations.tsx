import { Link } from 'react-router';
import { formatIsoDate } from '../../dates/calendar-date';
import { formatMoney } from '../../decimals/format-decimal';
import { offerTermsLabel } from '../../offers/models/offer-terms';
import { EmptyState } from '../../ui/empty-state';
import { ArrowRightIcon, SimulationIcon } from '../../ui/icons';
import { ListSkeleton } from '../../ui/list-skeleton';
import { quietButton, secondaryButton, surface } from '../../ui/styles';
import type { LinkedSimulationsState } from './use-linked-simulations';

/** The user's simulations on a forecast, with a link to them all. */
export function LinkedSimulations({
  title,
  emptyText,
  forecastId,
  state,
  onRetry,
}: {
  readonly title: string;
  readonly emptyText: string;
  readonly forecastId: string;
  readonly state: LinkedSimulationsState;
  readonly onRetry: () => void;
}) {
  return (
    <section aria-labelledby="linked-simulations-title" className="grid gap-3">
      <h2
        id="linked-simulations-title"
        className="m-0 flex items-center gap-2 text-lg font-semibold"
      >
        <SimulationIcon className="size-5 shrink-0 text-accent" />
        {title}
      </h2>
      <div className={surface}>
        {state.status === 'loading' && (
          <ListSkeleton label="Carregando simulações…" />
        )}
        {state.status === 'error' && (
          <div role="alert" className="grid justify-items-start gap-4 p-6">
            <p className="m-0">Não foi possível carregar as simulações.</p>
            <button
              type="button"
              className={secondaryButton}
              disabled={state.retrying}
              onClick={onRetry}
            >
              {state.retrying ? 'Tentando…' : 'Tentar novamente'}
            </button>
          </div>
        )}
        {state.status === 'ready' && state.total === 0 && (
          <EmptyState icon={SimulationIcon}>
            <p className="m-0 text-muted">{emptyText}</p>
          </EmptyState>
        )}
        {state.status === 'ready' && state.total > 0 && (
          <ul className="m-0 grid list-none p-0 motion-safe:animate-fade-in">
            {state.items.map((item) => (
              <li
                key={item.id}
                className="border-b border-border last:border-b-0"
              >
                <Link
                  to={`/simulacoes/${item.id}`}
                  className="group flex flex-wrap items-center justify-between gap-2 p-4 text-fg no-underline transition-colors duration-150 hover:bg-accent-soft"
                >
                  <span className="flex items-center gap-3 font-medium text-accent tabular-nums">
                    <SimulationIcon className="size-5 shrink-0 text-muted transition-colors duration-150 group-hover:text-accent" />
                    {formatMoney(item.principal)}
                  </span>
                  <span className="text-sm text-muted">
                    {offerTermsLabel(item)} ·{' '}
                    {formatIsoDate(item.investmentDate)} a{' '}
                    {formatIsoDate(item.maturityDate)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      {state.status === 'ready' && state.total > 0 && (
        <Link
          to={`/simulacoes?forecastId=${forecastId}`}
          className={`${quietButton} group gap-1 justify-self-start`}
        >
          Ver todas ({state.total})
          <ArrowRightIcon className="size-4 shrink-0 transition-transform duration-200 group-hover:translate-x-1" />
        </Link>
      )}
    </section>
  );
}
