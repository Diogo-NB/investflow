import { lazy, Suspense, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import {
  formatCurveValue,
  formatIndexDate,
  INDEX_LABELS,
  isMonthly,
  monthInput,
} from '../../curves/models/curve-terms';
import { lastDayOfMonth } from '../../dates/calendar-date';
import { LinkedSimulations } from '../../simulations/feature/linked-simulations';
import {
  AlertTriangleIcon,
  CurveIcon,
  PencilIcon,
  TrashIcon,
} from '../../ui/icons';
import { ListSkeleton } from '../../ui/list-skeleton';
import { PageTitle } from '../../ui/page-title';
import {
  primaryButton,
  quietButton,
  secondaryButton,
  surface,
} from '../../ui/styles';
import type { IndexForecastDetail } from '../models/index-forecast.types';
import { repeatedMonthsText } from '../utils/index-forecast-form';
import { IndexPageLabel } from './index-page-label';
import { useIndexForecastDetails } from './use-index-forecast-details';

// Keeps the charting library out of the details chunk.
const CurveChart = lazy(() =>
  import('../../curves/feature/curve-chart').then((module) => ({
    default: module.CurveChart,
  })),
);
const MonthlyCurveChart = lazy(() =>
  import('../../curves/feature/monthly-curve-chart').then((module) => ({
    default: module.MonthlyCurveChart,
  })),
);

const ConfirmDialog = lazy(() =>
  import('../../ui/confirm-dialog').then((module) => ({
    default: module.ConfirmDialog,
  })),
);

const CHART_LABELS = {
  values: 'Publicado',
  forecast: 'Sua previsão',
} as const;

function ForecastValues({
  forecast,
}: {
  readonly forecast: IndexForecastDetail;
}) {
  const { index } = forecast;
  const { published, repeated, expected } = forecast.valuesUsed;
  const monthly = isMonthly(index);
  const Chart = monthly ? MonthlyCurveChart : CurveChart;
  const rows = [
    ...(repeated
      ? [
          {
            ...repeated,
            note: monthly
              ? 'último valor publicado, até a primeira mudança'
              : 'taxa publicada, até a próxima mudança',
          },
        ]
      : []),
    ...expected.map((interval) => ({
      ...interval,
      note: interval.endDate === null ? 'vale em diante' : null,
    })),
  ];
  return (
    <section aria-labelledby="forecast-values-title" className="grid gap-3">
      <h2
        id="forecast-values-title"
        className="m-0 flex items-center gap-2 text-lg font-semibold"
      >
        <CurveIcon className="size-5 shrink-0 text-accent" />
        Valores usados
      </h2>
      <div className={`${surface} overflow-hidden`}>
        <Suspense
          fallback={
            <p className="m-0 flex h-72 items-center justify-center text-sm text-muted">
              Carregando o gráfico…
            </p>
          }
        >
          <Chart
            index={index}
            labels={CHART_LABELS}
            intervals={published}
            // The charts hold the last value onwards after its end.
            forecastIntervals={rows.map(({ startDate, endDate, value }) => ({
              startDate,
              value,
              endDate:
                endDate ??
                (monthly ? lastDayOfMonth(startDate.slice(0, 7)) : startDate),
            }))}
          />
        </Suspense>
        <div className="max-h-128 overflow-auto border-t border-border">
          <table className="w-full border-collapse text-left tabular-nums">
            <thead className="sticky top-0 bg-bg text-sm text-muted">
              <tr>
                <th scope="col" className="px-4 py-2 font-medium">
                  A partir de
                </th>
                <th scope="col" className="px-4 py-2 text-right font-medium">
                  {monthly ? 'Variação mensal' : 'Taxa anual'}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ startDate, value, note }) => (
                <tr
                  key={startDate}
                  className="border-t border-border align-top first:border-t-0"
                >
                  <td className="px-4 py-2">
                    {formatIndexDate(index, startDate)}
                    {note && (
                      <span className="block text-sm text-muted">{note}</span>
                    )}
                  </td>
                  <td className="px-4 py-2 text-right whitespace-nowrap">
                    {formatCurveValue(index, value)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

// One unusual month would count for all the months it is repeated for.
function RepeatedMonthsWarning({
  forecast: {
    index,
    valuesUsed: { published, repeated },
  },
}: {
  readonly forecast: IndexForecastDetail;
}) {
  const last = published.at(-1);
  if (!isMonthly(index) || !repeated || !last) return null;
  return (
    <p className="m-0 flex items-start gap-2 rounded-control border border-warning/40 bg-warning-soft p-3 text-sm text-warning">
      <AlertTriangleIcon className="size-5 shrink-0" />
      {repeatedMonthsText(
        {
          first: monthInput(repeated.startDate),
          last: monthInput(repeated.endDate),
        },
        `${formatCurveValue(index, last.value)} em ${formatIndexDate(index, last.endDate)}`,
      )}
    </p>
  );
}

export function IndexForecastDetailsPage() {
  const { forecastId = '' } = useParams();
  const { state, indexPath, retry, simulations, remove } =
    useIndexForecastDetails(forecastId);
  const [deleting, setDeleting] = useState(false);
  const inUse =
    simulations.state.status === 'ready' ? simulations.state.total : 0;

  // The market's is shown with the published values, on its index's page.
  if (
    state.status === 'ready' &&
    state.forecast.origin === 'SYSTEM' &&
    indexPath
  ) {
    return <Navigate replace to={indexPath} />;
  }
  return (
    <section aria-labelledby="forecast-title" className="grid gap-6">
      <title>
        {state.status === 'ready'
          ? `${state.forecast.name} | InvestFlow`
          : 'Previsão | InvestFlow'}
      </title>
      <IndexPageLabel
        index={state.status === 'ready' ? state.forecast.index : undefined}
      />
      {state.status === 'loading' && (
        <div className={surface}>
          <ListSkeleton label="Carregando previsão…" />
          <span id="forecast-title" hidden>
            Previsão
          </span>
        </div>
      )}
      {state.status === 'missing' && (
        <div className="grid justify-items-start gap-4">
          <h1 id="forecast-title" className="m-0 text-xl font-semibold">
            Previsão não encontrada
          </h1>
          <p className="m-0 text-muted">
            Ela pode ter sido excluída. As outras continuam na página de cada
            índice.
          </p>
          <Link to="/curvas" className={secondaryButton}>
            Ver curvas
          </Link>
        </div>
      )}
      {state.status === 'error' && (
        <div role="alert" className="grid justify-items-start gap-4">
          <h1 id="forecast-title" className="m-0 text-xl font-semibold">
            Não foi possível abrir a previsão
          </h1>
          <button
            type="button"
            className={secondaryButton}
            disabled={state.retrying}
            onClick={retry}
          >
            {state.retrying ? 'Tentando…' : 'Tentar novamente'}
          </button>
        </div>
      )}
      {state.status === 'ready' && state.forecast.origin === 'OWN' && (
        <>
          <header className="flex flex-wrap items-start justify-between gap-4">
            <PageTitle
              id="forecast-title"
              icon={CurveIcon}
              subtitle={`${INDEX_LABELS[state.forecast.index]} · valores publicados até ${formatIndexDate(state.forecast.index, state.forecast.valuesUsed.publishedThrough)}; depois, a sua previsão`}
            >
              {state.forecast.name}
            </PageTitle>
            <div className="flex flex-wrap gap-2">
              <Link to="editar" className={primaryButton}>
                <PencilIcon className="size-4 shrink-0" />
                Editar
              </Link>
              <button
                type="button"
                className={`${quietButton} gap-2 text-error`}
                onClick={() => {
                  remove.reset();
                  setDeleting(true);
                }}
              >
                <TrashIcon className="size-4 shrink-0" />
                Excluir
              </button>
            </div>
          </header>
          {deleting && inUse > 0 && (
            <div
              role="alert"
              className="grid justify-items-start gap-2 rounded-control border border-warning/40 bg-warning-soft p-4 text-sm"
            >
              <p className="m-0">
                {inUse === 1
                  ? '1 simulação usa esta previsão. Escolha outra previsão nela antes de excluí-la.'
                  : `${inUse} simulações usam esta previsão. Escolha outra previsão nelas antes de excluí-la.`}
              </p>
              <Link
                to={`/simulacoes?forecastId=${forecastId}`}
                className="text-accent"
              >
                {inUse === 1 ? 'Ver a simulação' : 'Ver as simulações'}
              </Link>
            </div>
          )}
          <RepeatedMonthsWarning forecast={state.forecast} />
          <ForecastValues forecast={state.forecast} />
          <LinkedSimulations
            title="Simulações com esta previsão"
            emptyText="Nenhuma das suas simulações usa esta previsão."
            listSearch={`forecastId=${forecastId}`}
            state={simulations.state}
            onRetry={simulations.retry}
          />
        </>
      )}
      {deleting && inUse === 0 && (
        <Suspense fallback={null}>
          <ConfirmDialog
            open
            onOpenChange={setDeleting}
            title="Excluir esta previsão?"
            description="A exclusão é definitiva."
            cancelLabel="Cancelar"
            confirmLabel={remove.pending ? 'Excluindo…' : 'Excluir previsão'}
            destructive
            pending={remove.pending}
            error={remove.problem ?? undefined}
            onConfirm={remove.run}
          />
        </Suspense>
      )}
    </section>
  );
}
