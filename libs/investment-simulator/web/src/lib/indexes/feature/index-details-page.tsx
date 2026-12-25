import { lazy, Suspense } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import {
  CONVENTION_LABELS,
  formatIndexValue,
  formatIndexDate,
  INDEX_LABELS,
  INDEXES,
  isMonthly,
} from '../../index-values/models/index-value-terms';
import { formatIsoDate } from '../../dates/calendar-date';
import { formatReturnPercent } from '../../decimals/format-decimal';
import { IndexUserForecasts } from '../../index-forecasts/feature/index-user-forecasts';
import type {
  ExpectedInterval,
  IndexForecastDetail,
} from '../../index-forecasts/models/index-forecast.types';
import {
  newIndexForecastPath,
  surveyedIntervals,
} from '../../index-forecasts/utils/index-forecast-form';
import type { EconomicIndex } from '../../offers/models/offer-terms';
import { LinkedSimulations } from '../../simulations/feature/linked-simulations';
import { IndexIcon, PlusIcon } from '../../ui/icons';
import { ListSkeleton } from '../../ui/list-skeleton';
import { PageLabel } from '../../ui/page-label';
import { PageTitle } from '../../ui/page-title';
import { primaryButton, secondaryButton, surface } from '../../ui/styles';
import type { EconomicIndexDetail } from '../models/economic-index.types';
import { useIndexDetails } from './use-index-details';

// Keeps the charting library out of the details chunk.
const IndexValuesChart = lazy(() =>
  import('../../index-values/feature/index-values-chart').then((module) => ({
    default: module.IndexValuesChart,
  })),
);
const MonthlyIndexValuesChart = lazy(() =>
  import('../../index-values/feature/monthly-index-values-chart').then(
    (module) => ({
      default: module.MonthlyIndexValuesChart,
    }),
  ),
);

interface IndexContent {
  readonly published: EconomicIndexDetail;
  readonly marketForecast: IndexForecastDetail;
}

function IndexTerms({
  published: { index, coverage },
  marketForecast: { survey, heldValue },
}: IndexContent) {
  const held = `${formatIndexValue(index, heldValue.value)} em diante`;
  const terms: [string, string][] = [
    [
      'Valores publicados',
      `${formatIndexDate(index, coverage.startDate)} a ${formatIndexDate(index, coverage.endDate)}`,
    ],
    [
      'Previsão do mercado',
      survey
        ? `Até ${formatIndexDate(index, survey.endDate)}, pelo Focus de ${formatIsoDate(survey.date)}`
        : 'Ainda não há',
    ],
    [
      'Depois',
      isMonthly(index)
        ? `${held}, ou ${formatReturnPercent(heldValue.annualEquivalent)} ao ano`
        : held,
    ],
  ];
  return (
    <dl
      className={`${surface} m-0 grid gap-x-6 gap-y-3 p-6 motion-safe:animate-fade-in sm:grid-cols-3`}
    >
      {terms.map(([label, value]) => (
        <div key={label} className="grid content-start gap-0.5">
          <dt className="text-sm text-muted">{label}</dt>
          <dd className="m-0 font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function IntervalRow({
  index,
  interval: { startDate, endDate, value },
}: {
  readonly index: EconomicIndex;
  readonly interval: ExpectedInterval;
}) {
  return (
    <tr className="border-t border-border first:border-t-0">
      <td className="px-4 py-2">{formatIndexDate(index, startDate)}</td>
      <td className="px-4 py-2">
        {endDate === null ? 'vale em diante' : formatIndexDate(index, endDate)}
      </td>
      <td className="px-4 py-2 text-right">{formatIndexValue(index, value)}</td>
    </tr>
  );
}

function IndexValues({
  published: { index, intervals },
  marketForecast,
}: IndexContent) {
  const monthly = isMonthly(index);
  const { survey, valuesUsed } = marketForecast;
  const { repeated, expected } = valuesUsed;
  const assumed = [...(repeated ? [repeated] : []), ...expected];
  const Chart = monthly ? MonthlyIndexValuesChart : IndexValuesChart;
  return (
    <section aria-labelledby="index-values-title" className="grid gap-3">
      <h2
        id="index-values-title"
        className="m-0 flex items-center gap-2 text-lg font-semibold"
      >
        <IndexIcon className="size-5 shrink-0 text-accent" />
        Valores por período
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
            forecastLabel="Previsão do mercado"
            intervals={intervals}
            forecastIntervals={surveyedIntervals(marketForecast)}
          />
        </Suspense>
        <div className="max-h-128 overflow-auto border-t border-border">
          <table className="w-full border-collapse text-left tabular-nums">
            <thead className="sticky top-0 bg-bg text-sm text-muted">
              <tr>
                <th scope="col" className="px-4 py-2 font-medium">
                  {monthly ? 'Mês inicial' : 'Início'}
                </th>
                <th scope="col" className="px-4 py-2 font-medium">
                  {monthly ? 'Mês final' : 'Fim'}
                </th>
                <th scope="col" className="px-4 py-2 text-right font-medium">
                  {monthly ? 'Variação mensal' : 'Taxa anual'}
                </th>
              </tr>
            </thead>
            <tbody>
              {intervals.map((interval) => (
                <IntervalRow
                  key={interval.startDate}
                  index={index}
                  interval={interval}
                />
              ))}
            </tbody>
            {survey && assumed.length > 0 && (
              <tbody>
                <tr className="border-t border-border bg-accent-soft">
                  <th
                    scope="rowgroup"
                    colSpan={3}
                    className="px-4 py-2 text-sm font-medium"
                  >
                    Previsão do mercado, pelo Focus de{' '}
                    {formatIsoDate(survey.date)}
                  </th>
                </tr>
                {assumed.map((interval) => (
                  <IntervalRow
                    key={interval.startDate}
                    index={index}
                    interval={interval}
                  />
                ))}
              </tbody>
            )}
          </table>
        </div>
      </div>
    </section>
  );
}

function IndexDetails({ index }: { readonly index: EconomicIndex }) {
  const { state, retry, simulations } = useIndexDetails(index);
  return (
    <section aria-labelledby="index-title" className="grid gap-6">
      <title>{`${INDEX_LABELS[index]} | InvestFlow`}</title>
      <PageLabel icon={IndexIcon}>
        <Link to="/indices" className="text-accent">
          Índices
        </Link>
      </PageLabel>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <PageTitle
          id="index-title"
          icon={IndexIcon}
          subtitle={`${CONVENTION_LABELS[index]}. Valores publicados pelo Banco Central.`}
        >
          {INDEX_LABELS[index]}
        </PageTitle>
        <Link to={newIndexForecastPath(index)} className={primaryButton}>
          <PlusIcon className="size-4 shrink-0" />
          Nova previsão
        </Link>
      </header>
      {state.status === 'loading' && (
        <div className={surface}>
          <ListSkeleton label="Carregando valores…" />
        </div>
      )}
      {state.status === 'error' && (
        <div role="alert" className="grid justify-items-start gap-4">
          <p className="m-0">Não foi possível carregar os valores do índice.</p>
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
      {state.status === 'ready' && (
        <>
          <IndexTerms {...state} />
          <IndexUserForecasts index={index} />
          <IndexValues {...state} />
          <LinkedSimulations
            title="Simulações com a previsão do mercado"
            emptyText="Nenhuma das suas simulações usa a previsão do mercado."
            forecastId={state.marketForecast.id}
            state={simulations.state}
            onRetry={simulations.retry}
          />
        </>
      )}
    </section>
  );
}

export function IndexDetailsPage() {
  const params = useParams();
  const index = INDEXES.find((known) => known === params['index']);
  return index ? (
    <IndexDetails key={index} index={index} />
  ) : (
    <Navigate replace to="/indices" />
  );
}
