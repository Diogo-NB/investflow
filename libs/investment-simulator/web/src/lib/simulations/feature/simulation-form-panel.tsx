import { useState } from 'react';
import { Controller } from 'react-hook-form';
import { Link } from 'react-router';
import { formatIsoDate } from '../../dates/calendar-date';
import { isPositiveDecimal } from '../../decimals/decimal-string';
import { formatMoney, formatPercentOf } from '../../decimals/format-decimal';
import { MaturityDateField } from '../../offers/ui/maturity-date-field';
import {
  maturityDayHint,
  titleRemuneration,
} from '../../offers/utils/title-type-terms';
import {
  REMUNERATIONS,
  REDEMPTION_LABELS,
  issuerAndNameLabel,
  offerTermsLabel,
  remunerationKindLabel,
  TITLE_TYPE_LABELS,
  type RemunerationKind,
  type TitleType,
} from '../../offers/models/offer-terms';
import { offerSelectGroups } from '../../offers/utils/offer-groups';
import { useOfferSimulations } from '../../offers/feature/use-offer-details';
import { BusinessDateField } from '../../business-calendar/business-date-field';
import { DecimalInput } from '../../ui/decimal-input';
import { EditForm } from '../../ui/edit-form';
import { FormField } from '../../ui/form-field';
import { SelectField, type SelectOption } from '../../ui/select-field';
import { ConfirmDialog } from '../../ui/confirm-dialog';
import {
  ArrowRightIcon,
  CheckCircleIcon,
  ChevronLeftIcon,
  IndexIcon,
  InfoIcon,
  OfferIcon,
  PlusIcon,
  SpinningRefreshIcon,
  SplitIcon,
} from '../../ui/icons';
import {
  bareInput,
  fieldBox,
  primaryButton,
  secondaryButton,
  surface,
} from '../../ui/styles';
import type { OfferSummary } from '../../offers/models/offer.types';
import type {
  CustodyFeeRule,
  SimulationOptions,
  SimulationWorkspace,
  TaxRules,
  TitleTypeOption,
} from '../models/simulation.types';
import { DELETED_FORECAST_MESSAGE } from '../utils/simulation-form';
import type { useSimulationForm } from './use-simulation-form';
import type { useSimulationTermsActions } from './use-simulation-terms-actions';
import { useRateReferenceHint } from '../../published-index-values/feature/use-rate-reference-hint';

type SimulationForm = ReturnType<typeof useSimulationForm>;

const legendClass =
  'float-left mb-4 w-full p-0 text-sm font-semibold tracking-wide text-muted uppercase';

function minimumTermFact({
  minimumTermMonths,
  minimumTermMonthsWithPriceIndex,
}: TitleTypeOption): string | null {
  const terms = [
    minimumTermMonths && `${minimumTermMonths} meses`,
    minimumTermMonthsWithPriceIndex &&
      `${minimumTermMonthsWithPriceIndex} meses com IPCA`,
  ].filter(Boolean);
  return terms.length > 0
    ? `vencimento mínimo de ${terms.join(', ou ')}`
    : null;
}

function custodyFeeFact({ annualRate, exemptBalance }: CustodyFeeRule): string {
  const above = isPositiveDecimal(exemptBalance)
    ? ` sobre o que passar de ${formatMoney(exemptBalance)}`
    : '';
  return `taxa de custódia de ${formatPercentOf(annualRate)}% ao ano${above}`;
}

function titleTypeHint({
  option,
  kind,
  taxRules: {
    incomeTax: { brackets },
  },
}: {
  readonly option: TitleTypeOption | undefined;
  readonly kind: RemunerationKind;
  readonly taxRules: TaxRules;
}): string | undefined {
  if (!option) return undefined;
  const { incomeTax } = option;
  const custodyFee = titleRemuneration(option, kind)?.custodyFee;
  const facts = [
    incomeTax.kind === 'REGRESSIVE'
      ? `IR regressivo de ${formatPercentOf(brackets[0].rate)}% a ${formatPercentOf(brackets[brackets.length - 1].rate)}%`
      : `IR de ${formatPercentOf(incomeTax.rate)}% em aplicações a partir de ${formatIsoDate(incomeTax.taxedFromInvestmentDate)}; isento antes`,
    minimumTermFact(option),
    custodyFee && custodyFeeFact(custodyFee),
  ];
  return facts.filter(Boolean).join(' · ');
}

function OfferPicker({
  simulation,
  offers,
  savedOffer,
  pending,
}: {
  readonly simulation: SimulationForm;
  readonly offers: readonly OfferSummary[];
  readonly savedOffer: SimulationWorkspace['offer'] | null;
  readonly pending: boolean;
}) {
  const { form, values, isOwnTerms, offer } = simulation;
  // A deleted offer is no longer listed but still names the saved choice.
  const deleted =
    savedOffer?.deleted === true && values.offerId === savedOffer.id;
  return (
    <Controller
      control={form.control}
      name="offerId"
      render={({ field, fieldState }) => (
        <FormField
          label="Oferta"
          // Issuer and apelido come with the offer; they are not terms.
          hint={offer && issuerAndNameLabel(offer)}
          error={
            fieldState.error?.message ??
            (deleted
              ? 'Oferta excluída. Escolha outra ou salve para manter estes termos só nesta simulação.'
              : undefined)
          }
        >
          {(control) => (
            <SelectField
              {...control}
              ref={field.ref}
              // Own terms and terms typed from scratch are not a listed offer.
              value={deleted || isOwnTerms ? '' : field.value}
              placeholder={
                isOwnTerms
                  ? 'Termos próprios'
                  : 'Escolha uma oferta ou preencha os termos'
              }
              disabled={pending || offers.length === 0}
              groups={offerSelectGroups(offers)}
              onValueChange={(value) => {
                const chosen = offers.find((offer) => offer.id === value);
                if (chosen) simulation.chooseOffer(chosen);
              }}
              onBlur={field.onBlur}
            />
          )}
        </FormField>
      )}
    />
  );
}

function TitleTypeField({
  simulation,
  options,
  pending,
}: {
  readonly simulation: SimulationForm;
  readonly options: SimulationOptions;
  readonly pending: boolean;
}) {
  const { form, values, isOwnTerms, title } = simulation;
  return (
    <Controller
      control={form.control}
      name="titleType"
      render={({ field, fieldState }) => (
        <FormField
          label="Título"
          hint={titleTypeHint({
            option: title,
            kind: values.remunerationKind,
            taxRules: options.taxRules,
          })}
          error={fieldState.error?.message}
        >
          {(control) =>
            // A title type never changes once the terms are saved, as on an
            // offer.
            isOwnTerms ? (
              <p
                id={control.id}
                aria-describedby={control['aria-describedby']}
                className="m-0 font-medium"
              >
                {TITLE_TYPE_LABELS[values.titleType]}
              </p>
            ) : (
              <SelectField
                {...control}
                ref={field.ref}
                value={values.titleType}
                placeholder="Escolha"
                disabled={pending}
                options={options.titleTypes.map(({ titleType }) => ({
                  value: titleType,
                  label: TITLE_TYPE_LABELS[titleType],
                }))}
                onValueChange={(value) =>
                  simulation.changeTitleType(value as TitleType)
                }
                onBlur={field.onBlur}
              />
            )
          }
        </FormField>
      )}
    />
  );
}

// The picker already says "Termos próprios"; this names where they came from.
function TermsBase({
  base,
}: {
  readonly base: SimulationWorkspace['basedOnOffer'];
}) {
  if (!base) return null;
  return (
    <p className="m-0 flex items-start gap-2 text-sm text-muted">
      <SplitIcon className="mt-0.5 size-4 shrink-0" />
      <span>
        Baseados em {offerTermsLabel(base)}
        {base.deleted && ' (excluída)'}
      </span>
    </p>
  );
}

// What saving does to the terms, said before the user saves.
function termsConsequence(simulation: SimulationForm): string | null {
  if (!simulation.termsChanged) return null;
  if (simulation.isOwnTerms) {
    return 'Ao salvar, os termos desta simulação mudam. Nenhuma oferta muda.';
  }
  return simulation.offer
    ? 'Ao salvar, esta simulação passa a ter termos próprios. A oferta não muda.'
    : 'Ao salvar, estes termos ficam só nesta simulação.';
}

type TermsActions = ReturnType<typeof useSimulationTermsActions>;

function TermsActionsBar({
  actions,
  dirty,
}: {
  readonly actions: TermsActions;
  readonly dirty: boolean;
}) {
  const [confirming, setConfirming] = useState<'return' | 'apply' | null>(null);
  const { base } = actions;
  const users = useOfferSimulations(
    confirming === 'apply' ? base?.id : undefined,
    { pageSize: 1 },
  ).state;
  const disabled = dirty || actions.pending;
  const close = () => {
    setConfirming(null);
    actions.returnToOffer.reset();
    actions.applyToOffer.reset();
  };
  const applyNotice = (() => {
    if (!base) return '';
    const count =
      users.status !== 'ready'
        ? 'As simulações que usam esta oferta serão recalculadas se o vencimento ou a remuneração mudar.'
        : users.total === 0
          ? 'Nenhuma outra simulação usa esta oferta.'
          : users.total === 1
            ? 'A simulação que usa esta oferta será recalculada se o vencimento ou a remuneração mudar.'
            : `As ${users.total} simulações que usam esta oferta serão recalculadas se o vencimento ou a remuneração mudar.`;
    return `A oferta ${offerTermsLabel(base)} passa a ter os termos desta simulação. Para seguir a oferta depois, use "Voltar à oferta". ${count}`;
  })();

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        {base && (
          <button
            type="button"
            className={secondaryButton}
            disabled={disabled}
            onClick={() => setConfirming('return')}
          >
            <ChevronLeftIcon className="size-4 shrink-0" />
            Voltar à oferta
          </button>
        )}
        {base && actions.canApply && (
          <button
            type="button"
            className={secondaryButton}
            disabled={disabled}
            onClick={() => setConfirming('apply')}
          >
            <ArrowRightIcon className="size-4 shrink-0" />
            Aplicar à oferta
          </button>
        )}
        <button
          type="button"
          className={secondaryButton}
          disabled={disabled}
          onClick={actions.savedOffer?.follow ?? actions.saveAsOffer}
        >
          <PlusIcon className="size-4 shrink-0" />
          {actions.savedOffer ? 'Seguir a oferta' : 'Salvar como oferta'}
        </button>
      </div>
      {actions.savedOffer?.failed && (
        <p role="alert">{actions.savedOffer.failed}</p>
      )}
      {dirty && (
        <p className="m-0 text-sm text-muted">Salve as alterações antes.</p>
      )}
      {base && (
        <>
          <ConfirmDialog
            open={confirming === 'return'}
            onOpenChange={(open) => !open && close()}
            title="Descartar os termos próprios?"
            description={`Esta simulação volta a seguir a oferta ${offerTermsLabel(base)}, e os termos próprios são descartados.`}
            cancelLabel="Manter termos próprios"
            confirmLabel={actions.pending ? 'Voltando…' : 'Voltar à oferta'}
            pending={actions.pending}
            error={actions.returnToOffer.failed ?? undefined}
            onConfirm={() => actions.returnToOffer.run(base)}
          />
          <ConfirmDialog
            open={confirming === 'apply'}
            onOpenChange={(open) => !open && close()}
            title={`Aplicar estes termos à oferta ${offerTermsLabel(base)}?`}
            description={applyNotice}
            cancelLabel="Cancelar"
            confirmLabel={actions.pending ? 'Aplicando…' : 'Aplicar à oferta'}
            pending={actions.pending}
            error={actions.applyToOffer.failed ?? undefined}
            onConfirm={() =>
              actions.applyToOffer.run({ target: base, onApplied: close })
            }
          />
        </>
      )}
    </div>
  );
}

function OfferSection({
  simulation,
  options,
  saved,
  pending,
  termsActions,
}: {
  readonly simulation: SimulationForm;
  readonly options: SimulationOptions;
  readonly saved: SimulationWorkspace | null;
  readonly pending: boolean;
  readonly termsActions: TermsActions | null;
}) {
  const consequence = termsConsequence(simulation);
  // No offer is behind terms typed from scratch, so the issuer is typed too.
  const issuerEditable =
    !simulation.title?.fixedIssuerName &&
    !simulation.offer &&
    !saved?.basedOnOffer;
  // Own terms as saved; a chosen offer replaces them until the next save.
  const showsOwnTerms =
    saved !== null && saved.offer === null && simulation.isOwnTerms;
  return (
    <fieldset disabled={pending} className="m-0 grid gap-4 border-0 p-0">
      <legend className={legendClass}>
        <span className="flex items-center gap-2">
          <OfferIcon className="size-4 shrink-0" />
          Oferta
        </span>
      </legend>
      <OfferPicker
        simulation={simulation}
        offers={options.offers}
        savedOffer={saved?.offer ?? null}
        pending={pending}
      />
      {showsOwnTerms && saved && <TermsBase base={saved.basedOnOffer} />}
      <TitleTypeField
        simulation={simulation}
        options={options}
        pending={pending}
      />
      <OfferTermFields
        simulation={simulation}
        pending={pending}
        issuerEditable={issuerEditable}
      />
      <div aria-live="polite">
        {consequence && (
          <p className="m-0 flex items-start gap-2 text-sm text-muted">
            <InfoIcon className="mt-0.5 size-4 shrink-0" />
            <span>{consequence}</span>
          </p>
        )}
      </div>
      {showsOwnTerms && saved && termsActions && (
        <TermsActionsBar actions={termsActions} dirty={simulation.isDirty} />
      )}
    </fieldset>
  );
}

// The fields a calculation reads, plus the issuer where no offer is behind
// the terms to give one.
function OfferTermFields({
  simulation,
  pending,
  issuerEditable,
}: {
  readonly simulation: SimulationForm;
  readonly pending: boolean;
  readonly issuerEditable: boolean;
}) {
  const { form, values, title } = simulation;
  const { errors } = form.formState;
  const kind = values.remunerationKind;
  const rateReferenceHint = useRateReferenceHint(kind);
  const maturityDay = titleRemuneration(title, kind)?.maturityDay ?? null;
  const kindOptions: SelectOption[] = (title?.remunerations ?? []).map(
    (option) => ({
      value: option.kind,
      label: remunerationKindLabel(values.titleType, option.kind),
    }),
  );

  return (
    <>
      {issuerEditable && (
        <FormField
          label="Emissor (opcional)"
          error={errors.issuerName?.message}
        >
          {(control) => (
            <div className={fieldBox}>
              <input
                {...control}
                {...form.register('issuerName')}
                value={values.issuerName}
                onChange={(event) =>
                  simulation.changeTerms({ issuerName: event.target.value })
                }
                type="text"
                maxLength={100}
                placeholder="Sem emissor"
                disabled={pending}
                className={bareInput}
              />
            </div>
          )}
        </FormField>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        <Controller
          control={form.control}
          name="remunerationKind"
          render={({ field, fieldState }) => (
            <FormField label="Remuneração" error={fieldState.error?.message}>
              {(control) => (
                <SelectField
                  {...control}
                  ref={field.ref}
                  value={values.remunerationKind}
                  placeholder="Escolha"
                  disabled={pending}
                  options={kindOptions}
                  onValueChange={(next) =>
                    simulation.changeKind(next as RemunerationKind)
                  }
                  onBlur={field.onBlur}
                />
              )}
            </FormField>
          )}
        />
        <FormField
          label={`Taxa (${REMUNERATIONS[kind].rateUnit})`}
          error={errors.rate?.message}
          hint={rateReferenceHint}
        >
          {(control) => (
            <DecimalInput
              {...control}
              {...form.register('rate')}
              value={values.rate}
              onChange={(event) =>
                simulation.changeTerms({ rate: event.target.value })
              }
              // Decimal keypads have no minus sign.
              inputMode={
                REMUNERATIONS[kind].isRateOverIndex ? 'text' : 'decimal'
              }
              suffix="%"
              placeholder={REMUNERATIONS[kind].rateExample}
            />
          )}
        </FormField>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        <Controller
          control={form.control}
          name="maturityDate"
          render={({ field, fieldState }) => (
            <FormField
              label="Vencimento"
              hint={
                maturityDay === null ? undefined : maturityDayHint(maturityDay)
              }
              error={fieldState.error?.message}
            >
              {(control) => (
                <MaturityDateField
                  {...control}
                  maturityDay={maturityDay}
                  ref={field.ref}
                  value={values.maturityDate}
                  onChange={(maturityDate) =>
                    simulation.changeTerms({ maturityDate })
                  }
                  onBlur={field.onBlur}
                  disabled={pending}
                />
              )}
            </FormField>
          )}
        />
        <Controller
          control={form.control}
          name="redemptionKind"
          render={({ field, fieldState }) => (
            <FormField label="Liquidez" error={fieldState.error?.message}>
              {(control) => (
                <SelectField
                  {...control}
                  ref={field.ref}
                  value={values.redemptionKind}
                  placeholder="Escolha"
                  disabled={pending}
                  options={(title?.redemptionKinds ?? []).map((option) => ({
                    value: option,
                    label: REDEMPTION_LABELS[option],
                  }))}
                  onValueChange={(redemptionKind) =>
                    simulation.changeTerms({
                      redemptionKind:
                        redemptionKind as typeof values.redemptionKind,
                    })
                  }
                  onBlur={field.onBlur}
                />
              )}
            </FormField>
          )}
        />
      </div>
    </>
  );
}

const newTabLink = 'text-accent underline';

function IndexForecastHint({
  simulation: { index, values, publishedCoverage, forecastOptions },
}: {
  readonly simulation: SimulationForm;
}) {
  const forecast = forecastOptions.find(({ id }) => id === values.forecastId);
  if (!index || !publishedCoverage || !forecast) return null;
  const isOwnForecast = forecast.origin === 'OWN';
  const after = (() => {
    if (isOwnForecast) return 'a sua previsão';
    return forecast.survey
      ? `o Focus até ${formatIsoDate(forecast.survey.endDate)}`
      : 'o último valor é mantido';
  })();
  const text = `Publicados até ${formatIsoDate(publishedCoverage.endDate)}; depois, ${after}.`;
  // In another tab, so what was typed here stays.
  return (
    <>
      {text}{' '}
      {isOwnForecast ? (
        <Link
          to={`/previsoes/${values.forecastId}`}
          target="_blank"
          className={newTabLink}
        >
          Ver previsão
          <span className="sr-only"> (abre em outra aba)</span>
        </Link>
      ) : (
        !forecastOptions.some(({ origin }) => origin === 'OWN') && (
          <Link
            to={`/previsoes/nova?indice=${index}`}
            target="_blank"
            className={newTabLink}
          >
            Criar previsão
            <span className="sr-only"> (abre em outra aba)</span>
          </Link>
        )
      )}
    </>
  );
}

function InvestmentFieldset({
  simulation,
  pending,
}: {
  readonly simulation: SimulationForm;
  readonly pending: boolean;
}) {
  const { form, values, index, forecastOptions } = simulation;
  // The options list every forecast of the index the user can choose.
  const deletedMessage =
    values.forecastId &&
    !forecastOptions.some(({ id }) => id === values.forecastId)
      ? DELETED_FORECAST_MESSAGE
      : undefined;
  const { errors } = form.formState;
  const forecastsOf = (origin: 'OWN' | 'SYSTEM') =>
    forecastOptions
      .filter((option) => option.origin === origin)
      .map(({ id, name, survey }) => ({
        value: id,
        label: name,
        ...(survey ? { detail: `Focus de ${formatIsoDate(survey.date)}` } : {}),
      }));
  const ownOptions = forecastsOf('OWN');

  return (
    <fieldset
      disabled={pending}
      className="m-0 grid gap-4 border-0 border-t border-border p-0 pt-6"
    >
      <legend className={legendClass}>Investimento</legend>
      <FormField label="Valor aplicado (R$)" error={errors.principal?.message}>
        {(control) => (
          <DecimalInput
            {...control}
            {...form.register('principal')}
            prefix="R$"
            placeholder="10.000,00"
          />
        )}
      </FormField>
      <Controller
        control={form.control}
        name="investmentDate"
        render={({ field, fieldState }) => (
          <FormField
            label="Data da aplicação"
            error={fieldState.error?.message}
            hint={
              values.titleType === 'TREASURY_BOND'
                ? 'Use a data da liquidação da compra. Precisa ser dia útil.'
                : 'Precisa ser dia útil.'
            }
          >
            {(control) => (
              <BusinessDateField
                {...control}
                ref={field.ref}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                disabled={pending}
              />
            )}
          </FormField>
        )}
      />
      {index && (
        <Controller
          control={form.control}
          name="forecastId"
          render={({ field, fieldState }) => (
            <FormField
              label={`Previsão do ${index}`}
              icon={IndexIcon}
              error={fieldState.error?.message ?? deletedMessage}
              hint={<IndexForecastHint simulation={simulation} />}
            >
              {(control) => (
                <SelectField
                  {...control}
                  ref={field.ref}
                  value={deletedMessage ? '' : values.forecastId}
                  placeholder="Escolha a previsão"
                  disabled={pending}
                  options={forecastsOf('SYSTEM')}
                  groups={
                    ownOptions.length > 0
                      ? [{ label: 'Minhas previsões', options: ownOptions }]
                      : []
                  }
                  onValueChange={simulation.changeForecast}
                  onBlur={field.onBlur}
                />
              )}
            </FormField>
          )}
        />
      )}
    </fieldset>
  );
}

function SaveHint({
  simulation,
  saved,
}: {
  readonly simulation: SimulationForm;
  readonly saved: SimulationWorkspace | null;
}) {
  const text = (() => {
    if (simulation.termsChanged) {
      return simulation.isOwnTerms
        ? 'Salvar altera os termos desta simulação e recalcula o resultado.'
        : 'Salvar guarda estes termos só nesta simulação e calcula o resultado.';
    }
    if (simulation.isOwnTerms) {
      return 'Salvar recalcula o resultado com os termos próprios.';
    }
    return saved
      ? 'Salvar recalcula o resultado com a oferta e os valores atuais do índice.'
      : 'Salvar cria a simulação e calcula o resultado.';
  })();
  return <p className="m-0 text-sm text-muted">{text}</p>;
}

interface SimulationFormPanelProps {
  readonly simulation: SimulationForm;
  readonly options: SimulationOptions;
  // The saved simulation; null while creating one.
  readonly saved: SimulationWorkspace | null;
  readonly pending: boolean;
  readonly upToDate: boolean;
  // What a saved simulation with its own terms can do with them.
  readonly termsActions: TermsActions | null;
  readonly onSave: () => void;
}

export function SimulationFormPanel({
  simulation,
  options,
  saved,
  pending,
  upToDate,
  termsActions,
  onSave,
}: SimulationFormPanelProps) {
  return (
    <EditForm
      aria-labelledby="inputs-title"
      className={`${surface} grid content-start gap-6 p-6 lg:sticky lg:top-6`}
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      <h2 id="inputs-title" className="m-0 text-lg font-semibold">
        Entradas
      </h2>
      <OfferSection
        simulation={simulation}
        options={options}
        saved={saved}
        pending={pending}
        termsActions={termsActions}
      />
      <InvestmentFieldset simulation={simulation} pending={pending} />

      <div className="grid gap-2 border-t border-border pt-6">
        <button
          type="submit"
          className={primaryButton}
          disabled={pending || upToDate}
        >
          {pending ? (
            <>
              <SpinningRefreshIcon />
              Salvando…
            </>
          ) : upToDate ? (
            <>
              <CheckCircleIcon />
              Resultado atualizado
            </>
          ) : (
            'Salvar e calcular'
          )}
        </button>
        <SaveHint simulation={simulation} saved={saved} />
      </div>
    </EditForm>
  );
}
