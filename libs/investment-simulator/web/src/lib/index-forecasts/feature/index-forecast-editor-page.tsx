import { zodResolver } from '@hookform/resolvers/zod';
import { useId, useState, type ReactNode } from 'react';
import {
  Controller,
  useFieldArray,
  useForm,
  useWatch,
  type FieldError,
  type UseFormReturn,
} from 'react-hook-form';
import { Link, Navigate, useParams } from 'react-router';
import { acceptedDates } from '../../business-calendar/business-calendar';
import { useMarketCurveId } from '../../curves/feature/use-market-curve';
import {
  formatCurveValue,
  formatIndexDate,
  isMonthly,
} from '../../curves/models/curve-terms';
import { formatIsoDate, todayInSaoPaulo } from '../../dates/calendar-date';
import type { LinkedSimulationsState } from '../../simulations/feature/use-linked-simulations';
import { ConfirmDialog } from '../../ui/confirm-dialog';
import { DateField } from '../../ui/date-field';
import { DecimalInput } from '../../ui/decimal-input';
import { EditForm } from '../../ui/edit-form';
import { FormField, type ControlProps } from '../../ui/form-field';
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  CurveIcon,
  PlusIcon,
  SpinningRefreshIcon,
  TrashIcon,
} from '../../ui/icons';
import { PageTitle } from '../../ui/page-title';
import {
  bareInput,
  fieldBox,
  primaryButton,
  quietButton,
  secondaryButton,
  surface,
} from '../../ui/styles';
import { useUnsavedChangesGuard } from '../../ui/use-unsaved-changes-guard';
import {
  blankSteps,
  changesSteps,
  hasPassed,
  repeatedMonths,
  repeatedMonthsText,
  STEP_LIMIT,
  indexForecastFormSchema,
  type StepRow,
  type IndexForecastFormValues,
} from '../utils/index-forecast-form';
import { IndexPageLabel } from './index-page-label';
import {
  useIndexForecastEditor,
  type IndexForecastEditorStart,
} from './use-index-forecast-editor';

type Editor = ReturnType<typeof useIndexForecastEditor>;
type ForecastForm = UseFormReturn<IndexForecastFormValues>;

// On phones a whole date needs the width the unit and the space around the
// remove icon would take.
const ROW_GRID =
  '-mr-2 grid grid-cols-[minmax(0,1fr)_5.75rem_2.75rem] gap-1.5 sm:mr-0 sm:grid-cols-[minmax(0,14rem)_minmax(0,10rem)_2.75rem] sm:gap-3';

function ImpactNotice({ state }: { readonly state: LinkedSimulationsState }) {
  if (state.status !== 'ready' || state.total === 0) return null;
  return (
    <p className="m-0 flex items-start gap-2 rounded-control border border-warning/40 bg-warning-soft p-3 text-sm text-warning motion-safe:animate-fade-in">
      <AlertTriangleIcon className="size-5 shrink-0" />
      {state.total === 1
        ? 'A simulação que usa esta previsão será recalculada.'
        : `As ${state.total} simulações que usam esta previsão serão recalculadas.`}
    </p>
  );
}

// The column header names the field; each row's label is for assistive
// technology.
function StepField({
  label,
  error,
  hint,
  children,
}: {
  readonly label: string;
  readonly error: FieldError | undefined;
  readonly hint?: string;
  readonly children: (control: ControlProps) => ReactNode;
}) {
  const id = useId();
  const errorId = error ? `${id}-error` : undefined;
  const hintId = hint ? `${id}-hint` : undefined;
  return (
    <div className="grid content-start gap-1.5">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      {children({
        id,
        'aria-describedby':
          [errorId, hintId].filter(Boolean).join(' ') || undefined,
        'aria-invalid': Boolean(error),
      })}
      {error && (
        <p id={errorId} className="m-0 text-sm text-error">
          {error.message}
        </p>
      )}
      {hint && (
        <p id={hintId} className="m-0 text-sm text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}

interface StepsUndo {
  readonly message: string;
  // Remounts the notice when a newer change replaces it.
  readonly serial: number;
  readonly steps: StepRow[];
  readonly startedBlank: boolean;
}

// Stable, so React calls it only when the element mounts.
function focusOnMount(element: HTMLElement | null) {
  element?.focus();
}

function StepsEditor({
  form,
  start,
  pending,
}: {
  readonly form: ForecastForm;
  readonly start: IndexForecastEditorStart;
  readonly pending: boolean;
}) {
  const { index, publishedThrough, lastPublishedValue, surveyDate } = start;
  const monthly = isMonthly(index);
  const steps = useFieldArray({ control: form.control, name: 'steps' });
  const watched = useWatch({ control: form.control, name: 'steps' });
  // Right after rows are added or removed, the watched values lag the field
  // list for one render; the form's own values never do.
  const rows =
    watched.length === steps.fields.length ? watched : form.getValues('steps');
  const [undo, setUndo] = useState<StepsUndo | null>(null);
  const [startedBlank, setStartedBlank] = useState(false);
  const errors = form.formState.errors.steps;
  const listError = errors?.message ?? errors?.root?.message;
  const repeated = repeatedMonths({ index, rows, publishedThrough });
  const accepted = acceptedDates(todayInSaoPaulo());
  const labels = {
    start: 'A partir de',
    value: monthly ? 'Variação no mês (%)' : 'Taxa anual (%)',
  };

  // Any other edit withdraws the offer, so undoing never discards it.
  const forget = () => setUndo(null);
  const remember = (message: string) =>
    setUndo((previous) => ({
      message,
      serial: (previous?.serial ?? 0) + 1,
      steps: form.getValues('steps').map((row) => ({ ...row })),
      startedBlank,
    }));

  // A repeated date is reported on one of the two rows, so changing either
  // checks them all.
  const revalidate = () => {
    if (form.formState.isSubmitted) void form.trigger('steps');
  };

  function restore() {
    if (!undo) return;
    form.setValue('steps', undo.steps, { shouldDirty: true });
    setStartedBlank(undo.startedBlank);
    setUndo(null);
    revalidate();
    // The restored rows mount after this render; the notice's button, which
    // had focus, is gone.
    requestAnimationFrame(() => form.setFocus('steps.0.start'));
  }

  function startBlank() {
    remember('Mudanças apagadas.');
    form.setValue('steps', blankSteps(index, publishedThrough), {
      shouldDirty: true,
    });
    form.clearErrors('steps');
    setStartedBlank(true);
  }

  return (
    <fieldset className="m-0 grid gap-3 border-0 p-0">
      <legend className="sr-only">Mudanças previstas</legend>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <p aria-hidden="true" className="m-0 text-sm font-medium">
          Mudanças previstas
        </p>
        {surveyDate && !startedBlank && (
          <button type="button" className={quietButton} onClick={startBlank}>
            Começar em branco
          </button>
        )}
      </div>
      {surveyDate && !startedBlank && (
        <p className="m-0 text-sm text-muted">
          Começamos com o Focus de {formatIsoDate(surveyDate)}. Mude o que você
          espera diferente.
        </p>
      )}
      <div
        aria-hidden="true"
        className={`${ROW_GRID} items-end text-sm text-muted`}
      >
        <span>{labels.start}</span>
        <span>{labels.value}</span>
      </div>
      <ol className="m-0 grid list-none gap-3 p-0">
        {steps.fields.map((field, i) => {
          const row = rows[i];
          const valueField = form.register(`steps.${i}.value`);
          return (
            <li key={field.id} className={ROW_GRID}>
              <StepField
                label={`${labels.start}, mudança ${i + 1}`}
                error={errors?.[i]?.start}
                hint={
                  row && hasPassed({ index, row, publishedThrough })
                    ? 'já passou'
                    : undefined
                }
              >
                {(control) => (
                  <Controller
                    control={form.control}
                    name={`steps.${i}.start`}
                    render={({ field: date }) => {
                      const change = (value: string) => {
                        forget();
                        date.onChange(value);
                        revalidate();
                      };
                      return monthly ? (
                        <div className={fieldBox}>
                          <input
                            {...control}
                            ref={date.ref}
                            value={date.value}
                            onChange={(event) => change(event.target.value)}
                            onBlur={date.onBlur}
                            type="text"
                            inputMode="numeric"
                            autoComplete="off"
                            placeholder="MM/AAAA"
                            maxLength={7}
                            className={`${bareInput} tabular-nums`}
                          />
                        </div>
                      ) : (
                        <DateField
                          {...control}
                          min={accepted.first}
                          max={accepted.last}
                          openTo={rows[i - 1]?.start}
                          ref={date.ref}
                          value={date.value}
                          onChange={change}
                          onBlur={date.onBlur}
                          disabled={pending}
                        />
                      );
                    }}
                  />
                )}
              </StepField>
              <StepField
                label={`${labels.value}, mudança ${i + 1}`}
                error={errors?.[i]?.value}
              >
                {(control) => (
                  <DecimalInput
                    {...control}
                    {...valueField}
                    onChange={(event) => {
                      forget();
                      return valueField.onChange(event);
                    }}
                    // Monthly variations can be negative.
                    inputMode={monthly ? 'text' : 'decimal'}
                    placeholder={
                      rows[i - 1]?.value.trim() || (monthly ? '0,4' : '12,5')
                    }
                  />
                )}
              </StepField>
              <button
                type="button"
                aria-label={`Remover mudança ${i + 1}`}
                title="Remover mudança"
                className={`${quietButton} min-w-11 self-start px-0 text-error`}
                disabled={steps.fields.length === 1}
                onClick={() => {
                  remember(`Mudança ${i + 1} removida.`);
                  steps.remove(i);
                  revalidate();
                }}
              >
                <TrashIcon className="size-5 shrink-0" />
              </button>
            </li>
          );
        })}
      </ol>
      {undo && (
        <div
          key={undo.serial}
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-border bg-bg py-1 pr-1 pl-3 text-sm motion-safe:animate-fade-in"
        >
          <span>{undo.message}</span>
          <button
            ref={focusOnMount}
            type="button"
            className={quietButton}
            onClick={restore}
          >
            Desfazer
          </button>
        </div>
      )}
      {listError && (
        <p role="alert" className="m-0 text-sm text-error">
          {listError}
        </p>
      )}
      <button
        type="button"
        className={`${secondaryButton} justify-self-start`}
        disabled={steps.fields.length >= STEP_LIMIT}
        onClick={() => {
          forget();
          steps.append(
            { start: '', value: '' },
            { focusName: `steps.${steps.fields.length}.start` },
          );
        }}
      >
        <PlusIcon className="size-4 shrink-0" />
        Adicionar mudança
      </button>
      <div aria-live="polite">
        {repeated && lastPublishedValue && (
          <div className="grid justify-items-start gap-1 rounded-control border border-warning/40 bg-warning-soft p-3 text-sm text-warning">
            <p className="m-0 flex items-start gap-2">
              <AlertTriangleIcon className="size-5 shrink-0" />
              {repeatedMonthsText(
                repeated,
                `${formatCurveValue(index, lastPublishedValue)} em ${formatIndexDate(index, publishedThrough)}`,
              )}
            </p>
            <button
              type="button"
              className={quietButton}
              onClick={() => {
                forget();
                form.setValue(`steps.${repeated.row}.start`, repeated.first, {
                  shouldDirty: true,
                });
                revalidate();
              }}
            >
              Começar em {repeated.first}
            </button>
          </div>
        )}
      </div>
      <p className="m-0 text-sm text-muted">
        {monthly
          ? 'Até a primeira mudança vale o último valor publicado'
          : 'A taxa publicada'}
        {lastPublishedValue &&
          ` (${formatCurveValue(index, lastPublishedValue)})`}
        {monthly ? '. ' : ' vale até a próxima mudança. '}A última vale em
        diante.
      </p>
    </fieldset>
  );
}

function EditorForm({
  editor,
  start,
}: {
  readonly editor: Editor;
  readonly start: IndexForecastEditorStart;
}) {
  const { index, forecast, initialValues } = start;
  const { save } = editor;
  const form = useForm<IndexForecastFormValues>({
    resolver: zodResolver(
      indexForecastFormSchema({
        index,
        baseline: forecast,
        today: todayInSaoPaulo(),
      }),
    ),
    defaultValues: initialValues,
    mode: 'onTouched',
  });
  const watched = useWatch({ control: form.control });
  const { errors, isDirty } = form.formState;
  const { pending, problem } = save;
  const blocker = useUnsavedChangesGuard(isDirty && !pending);
  const recalculates =
    forecast !== null &&
    isDirty &&
    changesSteps(forecast, {
      name: watched.name ?? '',
      steps: form.getValues('steps'),
    });

  const submit = form.handleSubmit((values) => {
    if (forecast) save.edit(forecast, values);
    else save.create(index, values);
  });

  return (
    <>
      <EditForm
        className={`${surface} grid max-w-2xl gap-4 p-4 sm:p-6`}
        onSubmit={(event) => void submit(event)}
      >
        <fieldset disabled={pending} className="m-0 grid gap-4 border-0 p-0">
          <FormField label="Nome" error={errors.name?.message}>
            {(control) => (
              <div className={fieldBox}>
                <input
                  {...control}
                  {...form.register('name')}
                  type="text"
                  maxLength={100}
                  placeholder="Queda lenta"
                  className={bareInput}
                />
              </div>
            )}
          </FormField>
          <StepsEditor form={form} start={start} pending={pending} />
        </fieldset>

        {recalculates && <ImpactNotice state={editor.simulations} />}

        <div aria-live="polite">
          {problem && (
            <div role="alert" className="grid justify-items-start gap-2">
              <p className="m-0 text-sm text-error">
                {problem.conflict
                  ? 'Esta previsão foi alterada em outro lugar. Recarregue para ver a versão salva; suas alterações nesta tela serão descartadas.'
                  : problem.message}
              </p>
              {problem.conflict && (
                <button
                  type="button"
                  className={secondaryButton}
                  onClick={() => void save.reload()}
                >
                  Recarregar
                </button>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            className={primaryButton}
            disabled={pending || (forecast !== null && !isDirty)}
          >
            {pending ? (
              <SpinningRefreshIcon className="size-5" />
            ) : (
              <CheckCircleIcon className="size-5 shrink-0" />
            )}
            {pending ? 'Salvando…' : 'Salvar previsão'}
          </button>
          <CancelLink start={start} />
        </div>
      </EditForm>
      <ConfirmDialog
        open={blocker.state === 'blocked'}
        onOpenChange={(open) => {
          if (!open && blocker.state === 'blocked') blocker.reset();
        }}
        title="Descartar alterações?"
        description="As alterações desta previsão ainda não foram salvas."
        cancelLabel="Continuar editando"
        confirmLabel="Descartar alterações"
        destructive
        onConfirm={() => blocker.proceed?.()}
      />
    </>
  );
}

// A new forecast was opened from its index's page.
function CancelLink({
  start: { forecast, index },
}: {
  readonly start: IndexForecastEditorStart;
}) {
  const curveId = useMarketCurveId(index);
  return (
    <Link
      to={
        forecast
          ? `/previsoes/${forecast.id}`
          : curveId
            ? `/curvas/${curveId}`
            : '/curvas'
      }
      className={secondaryButton}
    >
      Cancelar
    </Link>
  );
}

export function IndexForecastEditorPage() {
  const { forecastId } = useParams();
  const editor = useIndexForecastEditor(forecastId);
  const { setup } = editor;

  if (setup.status === 'index-missing') {
    return <Navigate replace to="/curvas" />;
  }
  if (setup.status === 'read-only') {
    return <Navigate replace to={`/previsoes/${forecastId}`} />;
  }

  const start = setup.status === 'ready' ? setup.start : null;
  return (
    <section aria-labelledby="forecast-editor-title" className="grid gap-6">
      <title>
        {forecastId === undefined
          ? 'Nova previsão | InvestFlow'
          : 'Editar previsão | InvestFlow'}
      </title>
      <IndexPageLabel index={start?.index} />
      {setup.status === 'loading' && (
        <p role="status" className="m-0 text-muted">
          <span id="forecast-editor-title">Carregando previsão…</span>
        </p>
      )}
      {setup.status === 'missing' && (
        <div className="grid justify-items-start gap-4">
          <h1 id="forecast-editor-title" className="m-0 text-xl font-semibold">
            Previsão não encontrada
          </h1>
          <p className="m-0 text-muted">Ela pode ter sido excluída.</p>
          <Link to="/curvas" className={secondaryButton}>
            Ver curvas
          </Link>
        </div>
      )}
      {setup.status === 'error' && (
        <div role="alert" className="grid justify-items-start gap-4">
          <h1 id="forecast-editor-title" className="m-0 text-xl font-semibold">
            Não foi possível abrir a previsão
          </h1>
          <button
            type="button"
            className={secondaryButton}
            disabled={setup.retrying}
            onClick={editor.retrySetup}
          >
            {setup.retrying ? 'Tentando…' : 'Tentar novamente'}
          </button>
        </div>
      )}
      {setup.status === 'ready' && start && (
        <>
          <header>
            <PageTitle
              id="forecast-editor-title"
              icon={CurveIcon}
              subtitle="Os valores já publicados vêm do app; você escreve só o que espera depois deles."
            >
              {start.forecast
                ? `Editar ${start.forecast.name}`
                : `Nova previsão do ${start.index}`}
            </PageTitle>
          </header>
          <EditorForm
            // A new form for each forecast and each reload; never per read, so
            // a refetch cannot discard unsaved input.
            key={`${start.forecast?.id ?? start.index}:${setup.loadGeneration}`}
            editor={editor}
            start={start}
          />
        </>
      )}
    </section>
  );
}
