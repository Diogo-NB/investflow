import { act, renderHook } from '@testing-library/react';
import {
  cdiForecast,
  cdiMarketForecast,
  cdiOffer,
  options,
  ownTermsWorkspace,
  remunerations,
  selicOffer,
  workspace,
} from '../../../testing/simulator-fixtures';
import type { SimulationWorkspace } from '../../models/simulation.types';
import type { SimulationFormValues } from '../../utils/simulation-form';
import { useSimulationForm } from '../use-simulation-form';

const initialValues: SimulationFormValues = {
  offerId: 'cdi-offer',
  principal: '10.000',
  investmentDate: '2026-01-02',
  titleType: 'CDB',
  issuerName: 'Banco Local',
  remunerationKind: 'CDI_PERCENTAGE',
  rate: '105',
  maturityDate: '2026-03-02',
  redemptionKind: 'DAILY',
  forecastId: 'cdi-market',
};

function render(
  overrides: Partial<Parameters<typeof useSimulationForm>[0]> = {},
) {
  return renderHook(() =>
    useSimulationForm({
      initialValues,
      options,
      ...overrides,
    }),
  );
}

// What saving sends, after validation.
async function submittedInput(form: {
  readonly current: ReturnType<typeof useSimulationForm>;
}) {
  let input: unknown = null;
  await act(() =>
    form.current.form.handleSubmit((submitted) => {
      input = form.current.toInput(submitted);
    })(),
  );
  return input;
}

const at125 = {
  remunerationTerms: { kind: 'CDI_PERCENTAGE', rate: '1.25' },
} as const;
const withoutCdiOffer = { ...options, offers: [selicOffer] };

describe('useSimulationForm', () => {
  it('moves the terms and the forecast to the title chosen', () => {
    const { result } = render();

    act(() => result.current.changeTitleType('TREASURY_BOND'));

    expect(result.current.values).toMatchObject({
      titleType: 'TREASURY_BOND',
      issuerName: 'Tesouro Nacional',
      remunerationKind: 'PREFIXED',
      rate: '',
      redemptionKind: 'DAILY',
      forecastId: '',
      principal: '10.000',
    });
  });

  it('keeps the forecast chosen while the index stays the same', () => {
    const { result } = render({
      initialValues: { ...initialValues, forecastId: 'cdi-forecast' },
      options: {
        ...options,
        remunerations: [
          ...remunerations,
          { ...remunerations[1], kind: 'CDI_PLUS' },
        ],
      },
    });
    expect(result.current.forecastOptions).toEqual([
      cdiMarketForecast,
      cdiForecast,
    ]);

    act(() => result.current.chooseOffer(cdiOffer));
    expect(result.current.values.forecastId).toBe('cdi-forecast');
    act(() => result.current.changeTitleType('LCI'));
    expect(result.current.values.forecastId).toBe('cdi-forecast');
    act(() => result.current.changeKind('CDI_PLUS'));
    expect(result.current.values).toMatchObject({
      rate: '',
      forecastId: 'cdi-forecast',
    });
    act(() => result.current.changeKind('SELIC_PERCENTAGE'));
    expect(result.current.values.forecastId).toBe('selic-market');
  });

  it('restarts the rate and the forecast when the remuneration kind changes', () => {
    const { result } = render();
    expect(result.current.isDirty).toBe(false);

    act(() => result.current.changeKind('SELIC_PERCENTAGE'));

    expect(result.current.values).toMatchObject({
      remunerationKind: 'SELIC_PERCENTAGE',
      rate: '',
      forecastId: 'selic-market',
    });
    expect(result.current.index).toBe('SELIC');
    expect(result.current.isDirty).toBe(true);

    act(() => result.current.changeKind('PREFIXED'));
    expect(result.current.values.forecastId).toBe('');
    expect(result.current.forecastOptions).toEqual([]);
    expect(result.current.index).toBeNull();
  });

  it('mirrors the chosen offer and keeps the investment', () => {
    const { result } = render();
    expect(result.current.offer).toBe(cdiOffer);

    act(() => result.current.chooseOffer(selicOffer));

    expect(result.current.offer).toBe(selicOffer);
    expect(result.current.values).toMatchObject({
      offerId: 'offer',
      principal: '10.000',
      issuerName: 'Outro',
      remunerationKind: 'SELIC_PERCENTAGE',
      rate: '100',
      maturityDate: '2028-12-29',
      redemptionKind: 'AT_MATURITY',
      forecastId: 'selic-market',
    });
  });

  it('compares the terms with the offer they came from', () => {
    const { result } = render();
    expect(result.current.termsChanged).toBe(false);
    expect(result.current.isOwnTerms).toBe(false);

    act(() => result.current.changeTerms({ rate: '110' }));
    expect(result.current.termsChanged).toBe(true);

    // Only the investment changed: the terms still follow the offer.
    act(() => result.current.changeTerms({ rate: '105' }));
    act(() => result.current.form.setValue('principal', '20.000'));
    expect(result.current.termsChanged).toBe(false);
  });

  it('shows current offer terms after a refresh and keeps the edited amount', () => {
    const { result, rerender } = renderHook(
      (currentOptions) =>
        useSimulationForm({ initialValues, options: currentOptions }),
      { initialProps: options },
    );
    act(() => result.current.form.setValue('principal', '20.000'));

    rerender({
      ...options,
      offers: options.offers.map((offer) =>
        offer.id === cdiOffer.id
          ? {
              ...cdiOffer,
              remunerationTerms: { kind: 'CDI_PERCENTAGE', rate: '1.15' },
            }
          : offer,
      ),
    });

    expect(result.current.termsChanged).toBe(false);
    expect(result.current.values).toMatchObject({
      principal: '20.000',
      rate: '115',
    });
  });

  it('preserves edited terms on a refresh and recognizes an undo to the current terms', () => {
    const refreshed = {
      ...options,
      offers: options.offers.map((offer) =>
        offer.id === cdiOffer.id
          ? {
              ...cdiOffer,
              remunerationTerms: {
                kind: 'CDI_PERCENTAGE' as const,
                rate: '1.15',
              },
            }
          : offer,
      ),
    };
    const { result, rerender } = renderHook(
      (currentOptions) =>
        useSimulationForm({ initialValues, options: currentOptions }),
      { initialProps: options },
    );

    act(() => result.current.changeTerms({ rate: '108' }));
    rerender(refreshed);
    expect(result.current.values.rate).toBe('108');
    expect(result.current.termsChanged).toBe(true);
    expect(result.current.isDirty).toBe(true);
    expect(result.current.toInput(result.current.values)).toMatchObject({
      ownTerms: { remunerationTerms: { rate: '1.08' } },
      basedOnOfferId: cdiOffer.id,
    });

    act(() => result.current.changeTerms({ rate: '115' }));
    expect(result.current.isDirty).toBe(false);
    expect(result.current.termsChanged).toBe(false);
    expect(result.current.toInput(result.current.values)).toHaveProperty(
      'offerId',
      cdiOffer.id,
    );
  });

  it('keeps the rate as it is typed, following whenever it equals the offer’s', async () => {
    const { result } = render();

    for (const [text, termsChanged] of [
      ['105,', true],
      ['105,0', false],
      ['105,05', true],
      ['105,0', false],
      ['105,', true],
      ['105', false],
      ['', true],
      ['105,05', true],
    ] as const) {
      act(() => result.current.changeTerms({ rate: text }));
      expect(result.current.values.rate).toBe(text);
      expect(result.current.termsChanged).toBe(termsChanged);
    }

    expect(await submittedInput(result)).toMatchObject({
      ownTerms: { remunerationTerms: { rate: '1.0505' } },
    });
  });

  it('follows the offer again when a title type change is undone by hand', async () => {
    const { result } = render();

    act(() => result.current.changeTitleType('TREASURY_BOND'));
    act(() => result.current.changeTitleType('CDB'));
    expect(result.current.values.issuerName).toBe('Banco Local');
    act(() => result.current.changeKind('CDI_PERCENTAGE'));
    act(() => result.current.changeTerms({ rate: '105' }));

    expect(result.current.isDirty).toBe(false);
    expect(await submittedInput(result)).toHaveProperty('offerId', cdiOffer.id);
  });

  describe('when the chosen offer is deleted while the form is open', () => {
    const deleted = {
      ...workspace,
      offer: { ...workspace.offer, revision: 3, deleted: true },
      terms: { ...workspace.terms, ...at125 },
    } as SimulationWorkspace;
    const lastTerms = {
      investment: { principal: '20000' },
      ownTerms: { remunerationTerms: at125.remunerationTerms },
    };

    it.each([
      ['a saved simulation', 'workspace', cdiOffer.id],
      // Only the simulation that followed it may keep it as its base.
      ['a duplicate', 'template', null],
    ])('saves %s with its last terms', async (_, source, basedOnOfferId) => {
      const { result, rerender } = renderHook(useSimulationForm, {
        initialProps: { initialValues, options, [source]: workspace },
      });
      act(() => result.current.form.setValue('principal', '20.000'));

      rerender({
        initialValues,
        options: withoutCdiOffer,
        [source]: deleted,
      });

      expect(result.current.values.rate).toBe('125');
      expect(await submittedInput(result)).toMatchObject({
        ...lastTerms,
        basedOnOfferId,
      });
    });

    it('keeps the last terms the options listed', async () => {
      const { result, rerender } = renderHook(useSimulationForm, {
        initialProps: { initialValues, options },
      });
      act(() => result.current.form.setValue('principal', '20.000'));
      rerender({
        initialValues,
        options: { ...options, offers: [{ ...cdiOffer, ...at125 }] },
      });

      rerender({ initialValues, options: withoutCdiOffer });

      expect(await submittedInput(result)).toMatchObject({
        ...lastTerms,
        basedOnOfferId: null,
      });
    });

    it('keeps the terms the user edited', async () => {
      const { result, rerender } = renderHook(useSimulationForm, {
        initialProps: { initialValues, options, workspace },
      });
      act(() => result.current.changeTerms({ rate: '108' }));

      rerender({
        initialValues,
        options: withoutCdiOffer,
        workspace: deleted,
      });

      expect(await submittedInput(result)).toMatchObject({
        ownTerms: { remunerationTerms: { rate: '1.08' } },
        basedOnOfferId: cdiOffer.id,
      });
    });
  });

  it('treats terms typed without an offer as changed', () => {
    const { result } = render({
      initialValues: { ...initialValues, offerId: '' },
    });

    expect(result.current.offer).toBeUndefined();
    expect(result.current.termsChanged).toBe(true);
  });

  it("recognizes the simulation's own terms until another offer is chosen", () => {
    const { result } = render({
      initialValues: { ...initialValues, offerId: '', rate: '110' },
      workspace: ownTermsWorkspace,
    });

    expect(result.current.isOwnTerms).toBe(true);
    expect(result.current.offer).toBeUndefined();
    expect(result.current.termsChanged).toBe(false);

    act(() => result.current.chooseOffer(selicOffer));
    expect(result.current.isOwnTerms).toBe(false);
    expect(result.current.offer).toBe(selicOffer);
  });

  it('reports no chosen offer when the saved one is no longer listed', () => {
    const { result } = render({
      options: { ...options, offers: [selicOffer] },
    });

    expect(result.current.offer).toBeUndefined();
  });

  it('shows rejections on their field', () => {
    const { result } = render();
    // Read once, as the form panel does, so React Hook Form tracks errors.
    expect(result.current.form.formState.errors).toEqual({});

    act(() =>
      result.current.showProblem({
        field: 'forecastId',
        message: 'Previsão excluída.',
        conflict: false,
      }),
    );
    expect(result.current.form.formState.errors.forecastId?.message).toBe(
      'Previsão excluída.',
    );
  });
});
