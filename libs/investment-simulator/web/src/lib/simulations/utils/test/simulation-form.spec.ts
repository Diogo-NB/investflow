import {
  cdiOffer,
  options,
  ownTermsWorkspace,
  remunerations,
  selicOffer,
  workspace,
} from '../../../testing/simulator-fixtures';
import type {
  EconomicIndex,
  RemunerationKind,
} from '../../../offers/models/offer-terms';
import { toOfferInput } from '../../../offers/utils/offer-form';
import type {
  SimulationOptions,
  SimulationWorkspace,
} from '../../models/simulation.types';
import {
  blankSimulationValues,
  forecastIdFor,
  offerTermValues,
  changesOfferTerms,
  duplicateValues,
  simulationFormSchema,
  simulationValues,
  toSimulationInput,
  offerFormValues,
  withSavedForecast,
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
    expect(errors({ ...valid, forecastId: 'gone' })).toEqual({
      forecastId: 'Sem previsão, escolha outra.',
    });
    // The market's of another index.
    expect(errors({ ...valid, forecastId: 'selic-market' })).toHaveProperty(
      'forecastId',
    );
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

  it.each<[string, RemunerationKind, EconomicIndex | null, string]>([
    ['keeps one of the same index', 'CDI_PERCENTAGE', 'CDI', 'chosen'],
    ['leaves one of another index', 'SELIC_PERCENTAGE', 'CDI', 'selic-market'],
    ['takes none for a fixed rate', 'PREFIXED', 'CDI', ''],
    ["starts from the market's", 'CDI_PERCENTAGE', null, 'cdi-market'],
  ])('%s when terms are of a kind', (_, kind, index, expected) => {
    expect(
      forecastIdFor({
        kind,
        chosen: index && { id: 'chosen', index },
        remunerations,
      }),
    ).toBe(expected);
  });

  describe('with a saved forecast the options do not list', () => {
    const savedOn = (
      kind: RemunerationKind,
      deleted = false,
    ): SimulationWorkspace => ({
      ...workspace,
      offer: { ...workspace.offer, remunerationTerms: { kind, rate: '1' } },
      forecast: {
        id: 'elsewhere',
        name: 'Queda',
        index: 'CDI',
        origin: 'OWN',
        deleted,
        surveyDate: null,
        usedFrom: null,
        heldFrom: null,
      },
    });

    it.each([simulationValues, duplicateValues])(
      'keeps it, deleted or not, only while the offer pays its index',
      (valuesOf) => {
        const forecastIds = (deleted: boolean) =>
          (['CDI_PERCENTAGE', 'SELIC_PERCENTAGE', 'PREFIXED'] as const).map(
            (kind) =>
              valuesOf(savedOn(kind, deleted), remunerations).forecastId,
          );
        expect(forecastIds(false)).toEqual(['elsewhere', 'selic-market', '']);
        // The form asks for another in place of a deleted one of its index.
        expect(forecastIds(true)).toEqual(['elsewhere', 'selic-market', '']);
      },
    );

    it('offers it by name only until it is deleted', () => {
      const listedIn = (
        listed: SimulationOptions,
        forecast: SimulationWorkspace['forecast'],
      ) =>
        withSavedForecast(listed, forecast).remunerations.map(
          ({ index, forecasts }) => [index, forecasts.map(({ name }) => name)],
        );
      const { forecast } = savedOn('CDI_PERCENTAGE');
      const unchanged = [
        [null, []],
        ['CDI', ['Do mercado', 'Queda lenta']],
        ['SELIC', ['Do mercado']],
        ['IPCA', []],
      ];
      const added = [
        [null, []],
        ['CDI', ['Do mercado', 'Queda lenta', 'Queda']],
        ['SELIC', ['Do mercado']],
        ['IPCA', []],
      ];
      const listing = withSavedForecast(options, forecast);

      expect(listedIn(options, null)).toEqual(unchanged);
      expect(listedIn(options, forecast)).toEqual(added);
      expect(listedIn(listing, forecast)).toEqual(added);
      expect(
        listedIn(listing, savedOn('CDI_PERCENTAGE', true).forecast),
      ).toEqual(unchanged);
    });
  });

  it('fills terms from an offer', () => {
    expect({ ...valid, ...offerTermValues(offer) }).toMatchObject({
      titleType: 'CDB',
      issuerName: 'Banco Local',
      rate: '110',
      maturityDate: '2028-12-29',
    });
  });
});
