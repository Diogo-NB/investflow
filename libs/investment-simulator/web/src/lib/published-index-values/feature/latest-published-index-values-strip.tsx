import { useId } from 'react';
import { formatIsoDate, formatShortMonth } from '../../dates/calendar-date';
import {
  formatExchangeRate,
  formatReturnPercent,
  formatVariationPercent,
} from '../../decimals/format-decimal';
import { ArrowDownIcon, ArrowUpIcon } from '../../ui/icons';
import { secondaryButton, surface } from '../../ui/styles';
import type {
  LatestPublishedIndexValue,
  PublishedIndex,
  PublishedIndexValueChange,
} from '../api/latest-published-index-values-api';
import { indexValueChangeLabel } from '../utils/index-value-change';
import { useLatestPublishedIndexValues } from './use-latest-published-index-values';

const STRIP_INDEXES: readonly {
  readonly index: PublishedIndex;
  readonly label: string;
}[] = [
  { index: 'CDI', label: 'CDI' },
  { index: 'SELIC', label: 'SELIC' },
  { index: 'SELIC_TARGET', label: 'Meta SELIC' },
  { index: 'IPCA', label: 'IPCA' },
  { index: 'USD_PTAX_SELL', label: 'Dólar PTAX' },
];

const stripWidth = 'w-full lg:w-lg lg:shrink-0';

function formatIndexValue({ value, unit }: LatestPublishedIndexValue): string {
  if (unit === 'BRL_PER_USD') return formatExchangeRate(value);
  return unit === 'FRACTION_PER_MONTH'
    ? formatVariationPercent(value)
    : formatReturnPercent(value);
}

function formatReferenceDate(
  isoDate: string,
  unit: (LatestPublishedIndexValue | PublishedIndexValueChange)['unit'],
): string {
  return unit === 'FRACTION_PER_MONTH'
    ? formatShortMonth(isoDate)
    : formatIsoDate(isoDate);
}

function IndexValueChange({
  change,
}: {
  readonly change: PublishedIndexValueChange;
}) {
  const { direction, size } = indexValueChangeLabel(change);
  const since = `desde ${formatReferenceDate(change.previousReferenceDate, change.unit)}`;
  if (direction === 'NONE') {
    return (
      <>
        Sem variação <span className="sr-only">{since}</span>
      </>
    );
  }
  const DirectionIcon = direction === 'UP' ? ArrowUpIcon : ArrowDownIcon;
  return (
    <span
      className={`flex items-center gap-1 font-medium ${direction === 'UP' ? 'text-accent' : 'text-error'}`}
    >
      <DirectionIcon className="size-3.5" />
      <span className="sr-only">
        {direction === 'UP' ? 'Alta de' : 'Queda de'}
      </span>
      {size}
      <span className="sr-only">{since}</span>
    </span>
  );
}

export function LatestPublishedIndexValuesStrip() {
  const { state, retry } = useLatestPublishedIndexValues();
  const captionId = useId();

  if (state.status === 'loading') {
    return (
      <div
        aria-hidden="true"
        className={`${surface} ${stripWidth} h-86 sm:h-30 motion-safe:animate-pulse`}
      />
    );
  }
  if (state.status === 'error') {
    return (
      <div
        role="alert"
        className={`${stripWidth} flex flex-wrap items-center justify-between gap-3`}
      >
        <p className="m-0 text-sm text-muted">
          Não foi possível carregar os índices.
        </p>
        <button
          type="button"
          className={secondaryButton}
          disabled={state.retrying}
          onClick={retry}
        >
          {state.retrying ? 'Tentando…' : 'Tentar novamente'}
        </button>
      </div>
    );
  }
  return (
    <section
      aria-labelledby={captionId}
      className={`${stripWidth} grid gap-2 motion-safe:animate-fade-in`}
    >
      <p id={captionId} className="m-0 text-sm text-muted">
        Banco Central: taxas ao ano, IPCA no mês, variação sobre o valor
        anterior
      </p>
      <dl className="m-0 grid grid-cols-2 gap-3 sm:grid-cols-[repeat(4,1fr)_auto]">
        {STRIP_INDEXES.map(({ index, label }) => {
          const latest = state.values.find((value) => value.index === index);
          return (
            <div key={index} className="grid content-start gap-0.5">
              <dt className="text-sm font-medium text-fg">{label}</dt>
              <dd className="m-0 text-lg/tight font-semibold text-fg">
                {latest ? formatIndexValue(latest) : '—'}
              </dd>
              {latest && (
                <>
                  <dd className="m-0 text-sm text-muted">
                    {latest.changeFromPrevious ? (
                      <IndexValueChange change={latest.changeFromPrevious} />
                    ) : (
                      '—'
                    )}
                  </dd>
                  <dd className="m-0 text-sm text-muted">
                    {formatReferenceDate(latest.referenceDate, latest.unit)}
                  </dd>
                </>
              )}
            </div>
          );
        })}
      </dl>
    </section>
  );
}
