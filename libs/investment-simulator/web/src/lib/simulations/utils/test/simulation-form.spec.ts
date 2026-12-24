import {
  cdiCurve as cdi,
  cdiOffer,
  options,
  ownTermsWorkspace,
  remunerations,
  selicOffer,
  workspace,
} from '../../../testing/simulator-fixtures';
import type { RemunerationOption } from '../../models/simulation.types';
import { toOfferInput } from '../../../offers/utils/offer-form';
import {
  blankSimulationValues,
  startsBeforeCurve,
  defaultIndexValues,
  offerTermValues,
  changesOfferTerms,
  duplicateValues,
  simulationFormSchema,
  simulationValues,
  toSimulationInput,
  offerFormValues,
  type SimulationFormValues,
} from '../simulation-form';

const offer = {
  ...selicOffer,
  issuerName: 'Banco Local',
  redemptionTerms: { kind: 'DAILY' as const },
  remunerationTerms: { kind: 'CDI_PERCENTAGE' as const, rate: '1.10' },
};

const valid: SimulationFormValues = {
  offerId: '',
  offerName: ' CDB digitado ',
  principal: '10.000,50',
  investmentDate: '2026-01-02',
  titleType: 'CDB',
  issuerName: 'Banco Local',
  remunerationKind: 'CDI_PERCENTAGE',
  rate: '110',
  maturityDate: '2026-03-02',
  redemptionKind: 'DAILY',
  curveId: 'cdi',
  userForecastId: '',
};

const typedOffer = (values: SimulationFormValues) =>
  toOfferInput(offerFormValues(values));

function errors(values: SimulationFormValues) {
  const result = simulationFormSchema(options).safeParse(values);
  return result.success
    ? {}
    : Object.fromEntries(
        result.error.issues.map((issue) => [issue.path[0], issue.message]),
      );
}

describe('simulation form', () => {
  it('accepts typed terms and builds the new offer payload', () => {
    expect(errors(valid)).toEqual({});
    expect(typedOffer(valid)).toEqual({
      titleType: 'CDB',
      name: 'CDB digitado',
      issuerName: 'Banco Local',
      maturityDate: '2026-03-02',
      redemptionTerms: { kind: 'DAILY' },
      remunerationTerms: { kind: 'CDI_PERCENTAGE', rate: '1.1' },
    });
  });

  it('tells terms that differ from their offer, however they were typed', () => {
    const offer = { ...cdiOffer };
    const same = simulationValues(workspace, remunerations);

    expect(changesOfferTerms(offer, same)).toBe(false);
    expect(changesOfferTerms(offer, { ...same, rate: '105,0' })).toBe(false);
    expect(changesOfferTerms(offer, { ...same, rate: '110' })).toBe(true);
    // A rate not yet valid differs too.
    expect(changesOfferTerms(offer, { ...same, rate: 'abc' })).toBe(true);
    expect(changesOfferTerms(undefined, same)).toBe(true);
  });

  it('counts the title type as a term and never the apelido', () => {
    const same = simulationValues(workspace, remunerations);

    expect(changesOfferTerms(cdiOffer, { ...same, titleType: 'LCA' })).toBe(
      true,
    );
    expect(changesOfferTerms(cdiOffer, { ...same, offerName: 'Outro' })).toBe(
      false,
    );
  });

  it('sends only the id of an existing offer and no curve for a fixed rate', () => {
    // The form clears the curve whenever the kind changes.
    const input = toSimulationInput({
      ...valid,
      offerId: 'offer',
      remunerationKind: 'PREFIXED',
      rate: '12,5',
      curveId: '',
    });
    expect(input.offerId).toBe('offer');
    expect(input.investment.curveId).toBeNull();
  });

  it('sends typed terms without an issuer', () => {
    expect(errors({ ...valid, issuerName: '  ' })).toEqual({});
    expect(typedOffer({ ...valid, issuerName: '  ' }).issuerName).toBeNull();
  });

  it('needs neither an offer nor a name for typed terms', () => {
    expect(errors({ ...valid, offerName: ' ' })).toEqual({});
    expect(typedOffer({ ...valid, offerName: ' ' }).name).toBeNull();
  });

  it('explains every invalid input in Portuguese', () => {
    expect(
      errors({
        ...valid,
        principal: '0',
        rate: 'abc',
        investmentDate: '31/02/2026',
        maturityDate: '',
        curveId: '',
      }),
    ).toEqual({
      principal: 'O valor aplicado deve ser maior que zero.',
      rate: 'Use apenas números, como 10.000,50.',
      investmentDate: 'Informe uma data válida no formato DD/MM/AAAA.',
      maturityDate: 'Informe a data.',
      curveId: 'Escolha a previsão do índice.',
    });
    expect(errors({ ...valid, maturityDate: '2026-01-02' })).toEqual({
      maturityDate: 'O vencimento deve ser depois da data da aplicação.',
    });
    expect(errors({ ...valid, rate: `1,${'1'.repeat(29)}` })).toEqual({
      rate: 'Taxa com casas decimais demais.',
    });
  });

  it("starts blank simulations with today, no offer and the market's forecast", () => {
    expect(blankSimulationValues('2026-10-10', options)).toMatchObject({
      offerId: '',
      investmentDate: '2026-10-10',
      titleType: 'CDB',
      issuerName: '',
      remunerationKind: 'CDI_PERCENTAGE',
      redemptionKind: 'AT_MATURITY',
      curveId: 'cdi',
    });
    const ownCurveFirst: RemunerationOption[] = [
      {
        ...remunerations[1],
        curves: [{ ...cdi, id: 'own', followsMarket: false }, cdi],
      },
    ];
    expect(defaultIndexValues('CDI_PERCENTAGE', ownCurveFirst)).toEqual({
      curveId: 'cdi',
      userForecastId: '',
    });
    expect(defaultIndexValues('PREFIXED', remunerations)).toEqual({
      curveId: '',
      userForecastId: '',
    });
  });

  it('edits saved simulations in the units the user typed', () => {
    expect(
      simulationValues(
        {
          ...workspace,
          simulation: {
            ...workspace.simulation,
            investment: {
              ...workspace.simulation.investment,
              principal: '10000.5',
            },
          },
        },
        remunerations,
      ),
    ).toEqual({
      ...valid,
      offerId: 'cdi-offer',
      offerName: 'Reserva',
      principal: '10000,5',
      rate: '105',
    });
  });

  it('duplicates own terms based on their offer, never sharing them', () => {
    expect(duplicateValues(ownTermsWorkspace, remunerations)).toMatchObject({
      offerId: 'cdi-offer',
      rate: '110',
    });
    const deletedBase = {
      ...ownTermsWorkspace,
      offer: {
        ...ownTermsWorkspace.offer,
        basedOn: { ...workspace.offer, deleted: true },
      },
    };
    expect(duplicateValues(deletedBase, remunerations).offerId).toBe('');
  });

  it("replaces a saved curve the offer's index no longer takes", () => {
    const movedTo = (kind: 'PREFIXED' | 'SELIC_PERCENTAGE') =>
      simulationValues(
        {
          ...workspace,
          offer: {
            ...workspace.offer,
            remunerationTerms: { kind, rate: '1' },
          },
        },
        remunerations,
      ).curveId;
    // The form hides the curve of a prefixed offer, so it must not send one.
    expect(movedTo('PREFIXED')).toBe('');
    // The only curve of the new index is chosen, so saving fixes it.
    expect(movedTo('SELIC_PERCENTAGE')).toBe('selic');
  });

  it('keeps a deleted saved curve so the form names it as missing', () => {
    const values = simulationValues(
      {
        ...workspace,
        curve: { ...workspace.curve!, deleted: true },
        simulation: {
          ...workspace.simulation,
          investment: { ...workspace.simulation.investment, curveId: 'gone' },
        },
      },
      remunerations,
    );
    expect(values.curveId).toBe('gone');
  });

  it('sends a forecast in place of a curve, and keeps a deleted one', () => {
    const chosen = { ...valid, curveId: '', userForecastId: 'cdi-forecast' };
    expect(errors(chosen)).toEqual({});
    expect(toSimulationInput(chosen).investment).toMatchObject({
      curveId: null,
      userForecastId: 'cdi-forecast',
    });

    const saved = (deleted: boolean) =>
      simulationValues(
        {
          ...workspace,
          curve: null,
          userForecast: { id: 'gone', name: 'Queda', deleted, usedFrom: null },
          simulation: {
            ...workspace.simulation,
            investment: {
              ...workspace.simulation.investment,
              curveId: null,
              userForecastId: 'gone',
            },
          },
        },
        remunerations,
      );
    expect(saved(true)).toMatchObject({ curveId: '', userForecastId: 'gone' });
    // One the index no longer takes gives way to the market's.
    expect(saved(false)).toMatchObject({ curveId: 'cdi', userForecastId: '' });
  });

  it('fills terms from an offer', () => {
    const filled = {
      ...valid,
      ...offerTermValues(
        offer,
        { curveId: '', userForecastId: '' },
        remunerations,
      ),
    };
    expect(filled).toMatchObject({
      titleType: 'CDB',
      issuerName: 'Banco Local',
      rate: '110',
      maturityDate: '2028-12-29',
      curveId: 'cdi',
    });
    expect(
      offerTermValues(
        offer,
        { curveId: 'selic', userForecastId: '' },
        remunerations,
      ).curveId,
    ).toBe('cdi');
  });

  it('warns only when the investment date precedes the curve', () => {
    expect(startsBeforeCurve('2026-01-02', cdi)).toBe(false);
    // After the curve's end its last value holds.
    expect(startsBeforeCurve('2029-01-03', cdi)).toBe(false);
    expect(startsBeforeCurve('2025-12-31', cdi)).toBe(true);
    expect(startsBeforeCurve('', cdi)).toBe(false);
    expect(startsBeforeCurve('2025-12-31', undefined)).toBe(false);
  });
});
