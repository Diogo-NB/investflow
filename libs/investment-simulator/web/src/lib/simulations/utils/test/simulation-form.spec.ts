import {
  cdiOffer,
  options,
  ownTermsWorkspace,
  remunerations,
  selicOffer,
  workspace,
} from '../../../testing/simulator-fixtures';
import { toOfferInput } from '../../../offers/utils/offer-form';
import {
  blankSimulationValues,
  defaultForecastId,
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
  forecastId: 'cdi-market',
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

  it('sends only the id of an existing offer and no forecast for a fixed rate', () => {
    // The form clears the forecast whenever the kind changes.
    const input = toSimulationInput({
      ...valid,
      offerId: 'offer',
      remunerationKind: 'PREFIXED',
      rate: '12,5',
      forecastId: '',
    });
    expect(input.offerId).toBe('offer');
    expect(input.investment).toMatchObject({ forecastId: null });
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
        forecastId: '',
      }),
    ).toEqual({
      principal: 'O valor aplicado deve ser maior que zero.',
      rate: 'Use apenas números, como 10.000,50.',
      investmentDate: 'Informe uma data válida no formato DD/MM/AAAA.',
      maturityDate: 'Informe a data.',
      forecastId: 'Escolha a previsão do índice.',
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
      forecastId: 'cdi-market',
    });
    expect(defaultForecastId('PREFIXED', remunerations)).toBe('');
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

  it("replaces a saved forecast the offer's index no longer takes", () => {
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
      ).forecastId;
    // The form hides the forecast of a prefixed offer, so it must not send one.
    expect(movedTo('PREFIXED')).toBe('');
    // The market's of the new index is chosen, so saving fixes it.
    expect(movedTo('SELIC_PERCENTAGE')).toBe('selic-market');
  });

  it('keeps a deleted forecast, so the form names it as missing', () => {
    const saved = (deleted: boolean) =>
      simulationValues(
        {
          ...workspace,
          forecast: {
            id: 'gone',
            name: 'Queda',
            origin: 'OWN',
            deleted,
            surveyDate: null,
            usedFrom: null,
            heldFrom: null,
          },
          simulation: {
            ...workspace.simulation,
            investment: {
              ...workspace.simulation.investment,
              forecastId: 'gone',
            },
          },
        },
        remunerations,
      );
    expect(saved(true).forecastId).toBe('gone');
    // One the index no longer takes gives way to the market's.
    expect(saved(false).forecastId).toBe('cdi-market');
  });

  it('fills terms from an offer', () => {
    const filled = {
      ...valid,
      ...offerTermValues({
        offer,
        currentForecastId: '',
        remunerations,
      }),
    };
    expect(filled).toMatchObject({
      titleType: 'CDB',
      issuerName: 'Banco Local',
      rate: '110',
      maturityDate: '2028-12-29',
      forecastId: 'cdi-market',
    });
    expect(
      offerTermValues({
        offer,
        currentForecastId: 'selic-market',
        remunerations,
      }).forecastId,
    ).toBe('cdi-market');
  });
});
