import { act, renderHook, waitFor } from '@testing-library/react';
import {
  apiFailure,
  fakeApi,
  harness,
} from '../../../testing/simulator-harness';
import {
  cdiForecast,
  cdiOffer,
  options,
  ownTermsWorkspace,
  selicOffer,
  workspace,
} from '../../../testing/simulator-fixtures';
import type {
  SimulationOptions,
  SimulationWorkspace,
} from '../../models/simulation.types';
import { useSimulationTermsActions } from '../use-simulation-terms-actions';

const API = '/api/investment-simulator';

function render(
  api: ReturnType<typeof fakeApi>,
  saved: SimulationWorkspace = ownTermsWorkspace,
  offers: SimulationOptions['offers'] = options.offers,
) {
  const wrapper = harness(api);
  const onDone = vi.fn(async () => undefined);
  const rendered = renderHook(
    () =>
      useSimulationTermsActions({
        workspace: saved,
        options: { ...options, offers },
        revision: 3,
        onDone,
      }),
    wrapper,
  );
  return { ...rendered, onDone, added: vi.spyOn(wrapper.toasts, 'add') };
}

function onOwnForecast(deleted = false): SimulationWorkspace {
  return {
    ...ownTermsWorkspace,
    simulation: {
      ...ownTermsWorkspace.simulation,
      investment: {
        ...ownTermsWorkspace.simulation.investment,
        forecastId: cdiForecast.id,
      },
    },
    forecast: {
      ...cdiForecast,
      index: 'CDI',
      deleted,
      surveyDate: null,
      usedFrom: null,
      heldFrom: null,
    },
  };
}

describe('useSimulationTermsActions', () => {
  it('offers the base while it can be chosen, and applying only to an own base', () => {
    const own = render(fakeApi({}));
    expect(own.result.current.base).toBe(cdiOffer);
    expect(own.result.current.canApply).toBe(true);

    const systemBase = render(fakeApi({}), {
      ...ownTermsWorkspace,
      basedOnOffer: { ...selicOffer, deleted: false },
    });
    expect(systemBase.result.current.base).toBe(selicOffer);
    expect(systemBase.result.current.canApply).toBe(false);

    const deletedBase = render(fakeApi({}), {
      ...ownTermsWorkspace,
      basedOnOffer: { ...cdiOffer, deleted: true },
    });
    expect(deletedBase.result.current.base).toBeUndefined();

    const following = render(fakeApi({}), workspace);
    expect(following.result.current.base).toBeUndefined();
  });

  describe('when the options and the workspace have the base at other revisions', () => {
    const fixedRate = { kind: 'PREFIXED', rate: '0.12' } as const;
    const { basedOnOffer } = ownTermsWorkspace;
    const cases = [
      [
        'options',
        [{ ...cdiOffer, revision: 1, remunerationTerms: fixedRate }],
        basedOnOffer,
      ],
      [
        'workspace',
        [cdiOffer],
        basedOnOffer && {
          ...basedOnOffer,
          revision: 1,
          remunerationTerms: fixedRate,
        },
      ],
    ] as const;

    it.each(cases)(
      'uses the newer one over stale %s',
      async (_, offers, base) => {
        const api = fakeApi({
          [`PATCH ${API}/offers/cdi-offer`]: undefined,
          [`PATCH ${API}/simulations/sim`]: { revision: 4 },
        });
        const saved = onOwnForecast();
        const { result, onDone } = render(
          api,
          { ...saved, basedOnOffer: base },
          offers,
        );
        const { base: target } = result.current;
        expect(target).toMatchObject({
          revision: 2,
          remunerationTerms: { kind: 'CDI_PERCENTAGE' },
        });
        if (!target) return;

        act(() => result.current.returnToOffer.run(target));
        await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
        const onApplied = vi.fn();
        act(() => result.current.applyToOffer.run({ target, onApplied }));
        await waitFor(() => expect(onApplied).toHaveBeenCalledOnce());
        expect(onDone).toHaveBeenCalledTimes(1);

        expect(api.bodies(`PATCH ${API}/simulations/sim`)).toMatchObject([
          { investment: { forecastId: 'cdi-forecast' } },
        ]);
        expect(api.bodies(`PATCH ${API}/offers/cdi-offer`)).toMatchObject([
          { revision: 2 },
        ]);
      },
    );

    it('offers no base the options stopped listing', () => {
      const { result } = render(fakeApi({}), ownTermsWorkspace, [selicOffer]);
      expect(result.current.base).toBeUndefined();
    });
  });

  // Own CDI terms on the user's forecast, over an offer of each kind.
  const FORECASTS_BY_BASE = [
    ['CDI_PERCENTAGE', false, 'cdi-forecast'],
    ['SELIC_PERCENTAGE', false, 'selic-market'],
    ['PREFIXED', false, null],
    // Nothing here asks for another in place of a deleted one.
    ['CDI_PERCENTAGE', true, 'cdi-market'],
  ] as const;

  it.each(FORECASTS_BY_BASE)(
    'returns to a %s offer (forecast deleted: %s) with the forecast %s',
    async (kind, deleted, forecastId) => {
      const api = fakeApi({
        [`PATCH ${API}/simulations/sim`]: { revision: 4 },
      });
      const { result, onDone } = render(api, onOwnForecast(deleted));

      act(() =>
        result.current.returnToOffer.run({
          ...cdiOffer,
          remunerationTerms: { kind, rate: '1.05' },
        }),
      );

      await waitFor(() => expect(onDone).toHaveBeenCalled());
      expect(api.bodies(`PATCH ${API}/simulations/sim`)).toEqual([
        {
          offerId: 'cdi-offer',
          investment: {
            principal: '10000',
            investmentDate: '2026-01-02',
            forecastId,
          },
          revision: 3,
        },
      ]);
    },
  );

  it('applies terms without patching the offer’s name or issuer or saving the simulation', async () => {
    const api = fakeApi({ [`PATCH ${API}/offers/cdi-offer`]: undefined });
    const { result, onDone } = render(api, onOwnForecast());
    const onApplied = vi.fn();

    act(() =>
      result.current.applyToOffer.run({
        target: { ...cdiOffer, name: 'Editada', issuerName: 'Banco novo' },
        onApplied,
      }),
    );

    await waitFor(() => expect(onApplied).toHaveBeenCalledOnce());
    expect(api.bodies(`PATCH ${API}/offers/cdi-offer`)).toEqual([
      {
        revision: 2,
        titleType: 'CDB',
        maturityDate: '2026-03-02',
        redemptionTerms: { kind: 'DAILY' },
        remunerationTerms: { kind: 'CDI_PERCENTAGE', rate: '1.1' },
      },
    ]);
    expect(api.calls()).toEqual([`PATCH ${API}/offers/cdi-offer`]);
    expect(onDone).not.toHaveBeenCalled();
  });

  it('follows nothing when applying to the offer fails', async () => {
    const api = fakeApi({
      [`PATCH ${API}/offers/cdi-offer`]: apiFailure(
        409,
        'OFFER_REVISION_CONFLICT',
      ),
    });
    const { result, onDone } = render(api);

    act(() =>
      result.current.applyToOffer.run({ target: cdiOffer, onApplied: vi.fn() }),
    );

    await waitFor(() =>
      expect(result.current.applyToOffer.failed).toBe(
        'Mensagem de OFFER_REVISION_CONFLICT.',
      ),
    );
    expect(api.calls()).toEqual([`PATCH ${API}/offers/cdi-offer`]);
    expect(onDone).not.toHaveBeenCalled();
  });

  it('creates one offer and then follows it on a separate click', async () => {
    const api = fakeApi({
      [`POST ${API}/offers`]: { offerId: 'new-offer' },
      [`PATCH ${API}/simulations/sim`]: { revision: 4 },
    });
    const { result, onDone, added } = render(api);

    act(() => result.current.saveAsOffer(undefined));
    act(() => result.current.saveAsOffer(undefined));

    await waitFor(() => expect(result.current.savedOffer).not.toBeNull());
    expect(api.calls()).toEqual([`POST ${API}/offers`]);
    expect(api.bodies(`POST ${API}/offers`)).toEqual([
      { ...ownTermsWorkspace.terms, name: cdiOffer.name },
    ]);
    expect(added).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Oferta CDB 110% do CDI salva em Minhas',
        data: { link: { to: '/ofertas/new-offer', label: 'Ver oferta' } },
      }),
    );
    expect(onDone).not.toHaveBeenCalled();
    await waitFor(() => expect(result.current.pending).toBe(false));
    act(() => result.current.savedOffer?.follow(undefined));
    await waitFor(() => expect(onDone).toHaveBeenCalledOnce());
    expect(api.bodies(`PATCH ${API}/simulations/sim`)).toMatchObject([
      { offerId: 'new-offer', investment: { forecastId: 'cdi-market' } },
    ]);
  });

  it('ignores a second action while one is pending', async () => {
    let release = () => undefined as void;
    const api = fakeApi({
      [`PATCH ${API}/simulations/sim`]: () =>
        new Promise((resolve) => {
          release = () => resolve({ revision: 4 });
        }),
    });
    const { result, onDone } = render(api);

    act(() => result.current.returnToOffer.run(cdiOffer));
    act(() => result.current.returnToOffer.run(cdiOffer));
    await waitFor(() => expect(api.calls()).toHaveLength(1));
    // The form stays locked until the editor restarts from the saved version.
    let restarted: (value: undefined) => void = () => undefined;
    onDone.mockImplementation(
      () =>
        new Promise<undefined>((resolve) => {
          restarted = resolve;
        }),
    );
    release();

    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(result.current.pending).toBe(true);
    restarted(undefined);
    await waitFor(() => expect(result.current.pending).toBe(false));
    expect(api.calls()).toHaveLength(1);
  });
});
