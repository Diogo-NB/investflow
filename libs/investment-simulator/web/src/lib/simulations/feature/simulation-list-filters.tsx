import { useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  REMUNERATION_KINDS,
  REMUNERATIONS,
  TITLE_TYPE_LABELS,
  TITLE_TYPES,
} from '../../offers/models/offer-terms';
import { offerSelectGroups } from '../../offers/utils/offer-groups';
import { useApiFetch } from '../../routes/investment-simulator-deps';
import { FormField } from '../../ui/form-field';
import {
  SelectField,
  type SelectGroup,
  type SelectOption,
} from '../../ui/select-field';
import {
  CurveIcon,
  FilterIcon,
  OfferIcon,
  SearchIcon,
  XIcon,
  type IconComponent,
} from '../../ui/icons';
import {
  bareInput,
  fieldBox,
  quietButton,
  secondaryButton,
} from '../../ui/styles';
import { simulationOptionsQuery } from '../api/simulation-api';
import type {
  CalculationStatus,
  SimulationOptions,
} from '../models/simulation.types';
import type {
  SimulationListFilterChange,
  SimulationListFilters,
  SimulationListSort,
} from '../utils/simulation-list-search';

// Base UI keeps an empty value for the placeholder, so "all" needs its own.
const ALL = 'ALL';
const NEWEST = 'NEWEST';

const SORT_OPTIONS: readonly SelectOption[] = [
  { value: NEWEST, label: 'Mais recentes' },
  { value: 'netAnnualReturn', label: 'Maior rentabilidade líquida' },
];

export function SimulationSortField({
  sort,
  onSortChange,
}: {
  readonly sort: SimulationListSort | undefined;
  readonly onSortChange: (sort: SimulationListSort | null) => void;
}) {
  return (
    <FormField label="Ordenar por">
      {(control) => (
        <SelectField
          {...control}
          value={sort ?? NEWEST}
          placeholder="Mais recentes"
          options={SORT_OPTIONS}
          onValueChange={(next) =>
            onSortChange(next === NEWEST ? null : 'netAnnualReturn')
          }
        />
      )}
    </FormField>
  );
}

const TITLE_TYPE_OPTIONS: SelectOption[] = [
  { value: ALL, label: 'Todos' },
  ...TITLE_TYPES.map((type) => ({
    value: type,
    label: TITLE_TYPE_LABELS[type],
  })),
];

const KIND_OPTIONS: SelectOption[] = [
  { value: ALL, label: 'Todas' },
  ...REMUNERATION_KINDS.map((kind) => ({
    value: kind,
    label: REMUNERATIONS[kind].label,
  })),
];

const STATUS_LABELS: Record<CalculationStatus, string> = {
  CALCULATED: 'Calculada',
  PENDING: 'Calculando',
  INVALID: 'Requer ação',
  FAILED: 'Falha técnica',
};

// Rows of a calculated simulation whose premises changed read "Desatualizado".
const STATUS_OPTIONS: SelectOption[] = [
  { value: ALL, label: 'Todas' },
  ...(Object.keys(STATUS_LABELS) as CalculationStatus[]).map((status) => ({
    value: status,
    label: STATUS_LABELS[status],
    detail:
      status === 'CALCULATED' ? 'Inclui resultados desatualizados' : undefined,
  })),
];

// A filter from a link may name an offer or forecast no longer listed.
function withUnlisted(
  groups: SelectGroup[],
  value: string | undefined,
  label: string,
): SelectGroup[] {
  const listed = groups.some((group) =>
    group.options.some((option) => option.value === value),
  );
  return value && !listed
    ? [{ label: 'Indisponível', options: [{ value, label }] }, ...groups]
    : groups;
}

// Each kind of an index lists the same values, so they are kept once.
function indexForecastGroups({
  remunerations,
}: SimulationOptions): SelectGroup[] {
  const market = new Map<string, SelectOption>();
  const ownForecasts = new Map<string, SelectOption>();
  const own = new Map<string, SelectOption>();
  const others = new Map<string, SelectOption>();
  for (const { index, curves, forecasts } of remunerations) {
    if (!index) continue;
    for (const { id, name, origin } of forecasts) {
      if (origin === 'SYSTEM') {
        market.set(id, { value: id, label: `${name}, ${index}` });
      } else {
        ownForecasts.set(id, { value: id, label: name, detail: index });
      }
    }
    for (const { id, name, origin, marketForecast } of curves) {
      if (marketForecast) continue;
      const group = origin === 'OWN' ? own : others;
      group.set(id, { value: id, label: name });
    }
  }
  return [
    { label: 'Do mercado', options: [...market.values()] },
    { label: 'Minhas previsões', options: [...ownForecasts.values()] },
    { label: 'Minhas curvas', options: [...own.values()] },
    { label: 'Outras curvas', options: [...others.values()] },
  ].filter(({ options }) => options.length > 0);
}

function FilterSelect({
  label,
  icon,
  value,
  allLabel = 'Todas',
  options,
  groups,
  disabled,
  onChange,
}: {
  readonly label: string;
  readonly icon?: IconComponent;
  readonly value: string | undefined;
  readonly allLabel?: string;
  readonly options?: readonly SelectOption[];
  readonly groups?: readonly SelectGroup[];
  readonly disabled?: boolean;
  readonly onChange: (value: string | null) => void;
}) {
  return (
    <FormField label={label} icon={icon}>
      {(control) => (
        <SelectField
          {...control}
          value={value ?? ALL}
          placeholder={allLabel}
          disabled={disabled}
          options={[
            ...(groups ? [{ value: ALL, label: allLabel }] : []),
            ...(options ?? []),
          ]}
          groups={groups ?? []}
          onValueChange={(next) => onChange(next === ALL ? null : next)}
        />
      )}
    </FormField>
  );
}

export function SimulationListFilterBar({
  filters,
  sort,
  onChange,
  onSortChange,
  onClear,
}: {
  readonly filters: SimulationListFilters;
  readonly sort: SimulationListSort | undefined;
  readonly onChange: (change: SimulationListFilterChange) => void;
  readonly onSortChange: (sort: SimulationListSort | null) => void;
  readonly onClear: () => void;
}) {
  const fetchFn = useApiFetch();
  // Already cached when the user came from a simulation.
  const options = useQuery(simulationOptionsQuery(fetchFn));
  const panelId = useId();
  // Phones only: the stacked filters would push every row below the fold.
  const [expanded, setExpanded] = useState(false);
  const active = Object.keys(filters).length;

  // Laid out by its own width, not the window's: the page and the investment
  // plan's picker dialog both render it.
  return (
    <div
      role="search"
      aria-label="Filtrar simulações"
      className="@container grid gap-4"
    >
      {/* Sorting narrows nothing, so it stays out of the collapsed filters. */}
      <div className="flex items-end gap-3">
        <button
          type="button"
          className={`${secondaryButton} shrink-0 @xl:hidden`}
          aria-expanded={expanded}
          aria-controls={panelId}
          onClick={() => setExpanded(!expanded)}
        >
          <FilterIcon className="size-5 shrink-0" />
          {active > 0 ? `Filtros (${active})` : 'Filtros'}
          <span
            aria-hidden="true"
            className={`text-muted transition-transform duration-150 ${expanded ? 'rotate-180' : ''}`}
          >
            ▾
          </span>
        </button>
        <div className="min-w-0 flex-1 @xl:ml-auto @xl:max-w-72">
          <SimulationSortField sort={sort} onSortChange={onSortChange} />
        </div>
      </div>
      <div
        id={panelId}
        className={`${expanded ? 'grid' : 'hidden'} items-end gap-4 @lg:grid-cols-2 @xl:grid @4xl:grid-cols-[repeat(5,minmax(0,1fr))_auto]`}
      >
        <form
          // A new search remounts the field with the current one.
          key={filters.q}
          className="col-span-full flex items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const q = String(new FormData(event.currentTarget).get('q') ?? '');
            onChange({ q: q.trim() || null });
          }}
        >
          <div className="min-w-0 flex-1">
            <FormField label="Buscar por oferta ou emissor">
              {(control) => (
                <div className={fieldBox}>
                  <SearchIcon className="ml-3 size-5 shrink-0 text-muted" />
                  <input
                    {...control}
                    name="q"
                    type="search"
                    maxLength={100}
                    defaultValue={filters.q}
                    className={bareInput}
                  />
                </div>
              )}
            </FormField>
          </div>
          <button type="submit" className={secondaryButton}>
            <SearchIcon className="size-4 shrink-0" />
            Buscar
          </button>
        </form>
        <FilterSelect
          label="Oferta"
          icon={OfferIcon}
          value={filters.offerId}
          groups={
            options.data
              ? withUnlisted(
                  offerSelectGroups(options.data.offers),
                  filters.offerId,
                  'Oferta excluída',
                )
              : []
          }
          disabled={!options.data}
          onChange={(value) => onChange({ offerId: value })}
        />
        <FilterSelect
          label="Previsão"
          icon={CurveIcon}
          value={filters.forecastId ?? filters.curveId}
          groups={
            options.data
              ? withUnlisted(
                  indexForecastGroups(options.data),
                  filters.forecastId ?? filters.curveId,
                  'Previsão excluída',
                )
              : []
          }
          disabled={!options.data}
          onChange={(value) => {
            const isForecast = options.data?.remunerations.some(
              ({ forecasts }) => forecasts.some(({ id }) => id === value),
            );
            onChange({
              curveId: isForecast ? null : value,
              forecastId: isForecast ? value : null,
            });
          }}
        />
        <FilterSelect
          label="Título"
          value={filters.titleType}
          allLabel="Todos"
          options={TITLE_TYPE_OPTIONS}
          onChange={(value) => onChange({ titleType: value })}
        />
        <FilterSelect
          label="Remuneração"
          value={filters.remunerationKind}
          options={KIND_OPTIONS}
          onChange={(value) => onChange({ remunerationKind: value })}
        />
        <FilterSelect
          label="Situação"
          value={filters.calculationStatus}
          options={STATUS_OPTIONS}
          onChange={(value) => onChange({ calculationStatus: value })}
        />
        <button
          type="button"
          className={`${quietButton} gap-1`}
          disabled={active === 0}
          onClick={onClear}
        >
          <XIcon className="size-4 shrink-0" />
          Limpar filtros
        </button>
      </div>
      {options.isError && (
        <p className="m-0 text-sm text-muted">
          Não foi possível carregar as ofertas e previsões para filtrar.{' '}
          <button
            type="button"
            className="cursor-pointer border-0 bg-transparent p-0 text-accent underline"
            onClick={() => void options.refetch()}
          >
            Tentar novamente
          </button>
        </p>
      )}
    </div>
  );
}
