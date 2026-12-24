import type { OfferSummary } from '../models/offer.types';
import { todayInSaoPaulo } from '../../dates/calendar-date';
import { options, treasuryOffer } from '../../testing/simulator-fixtures';
import {
  changesOfferTerms,
  offerEdit,
  offerFormSchema,
  offerValues,
  toOfferInput,
} from './offer-form';

const offer: OfferSummary = {
  id: 'offer',
  titleType: 'CDB',
  name: 'CDB 110% do CDI',
  issuerName: 'Banco Local',
  maturityDate: '2028-12-29',
  redemptionTerms: { kind: 'DAILY' },
  remunerationTerms: { kind: 'CDI_PERCENTAGE', rate: '1.1' },
  origin: 'OWN',
  revision: 4,
};

describe('offerEdit', () => {
  it('sends only the changed fields with the edited revision', () => {
    expect(
      offerEdit(offer, {
        ...offerValues(offer),
        name: ' CDB 112% do CDI ',
        issuerName: '',
        rate: '112',
      }),
    ).toEqual({
      revision: 4,
      name: 'CDB 112% do CDI',
      issuerName: null,
      remunerationTerms: { kind: 'CDI_PERCENTAGE', rate: '1.12' },
    });
  });

  it('treats a value typed differently but equal as unchanged', () => {
    expect(
      offerEdit(offer, {
        ...offerValues(offer),
        rate: '110,00',
        name: 'CDB 110% do CDI ',
      }),
    ).toEqual({ revision: 4 });
  });
});

describe('offerFormSchema', () => {
  it('requires the day of the month a bond matures on', () => {
    const values = offerValues(treasuryOffer);
    const schema = offerFormSchema(options.titleTypes);

    expect(schema.safeParse(values).success).toBe(true);
    const wrongDay = schema.safeParse({
      ...values,
      maturityDate: '2032-08-16',
    });
    expect(wrongDay.error?.issues.map(({ path }) => path[0])).toEqual([
      'maturityDate',
    ]);
  });

  it('accepts an offer without a name, sent as null', () => {
    const values = { ...offerValues(offer), name: '  ' };

    expect(offerFormSchema(options.titleTypes).safeParse(values).success).toBe(
      true,
    );
    expect(toOfferInput(values).name).toBeNull();
  });

  it.each([
    ['SELIC_PLUS', '0', []],
    ['IPCA_PLUS', '-1,58', []],
    [
      'IPCA_PLUS',
      '-100',
      ['A taxa somada ao índice deve ser maior que -100%.'],
    ],
    ['CDI_PERCENTAGE', '-110', ['A taxa deve ser maior que zero.']],
    ['PREFIXED', '0', ['A taxa deve ser maior que zero.']],
    ['PREFIXED', '', ['Informe a taxa.']],
  ] as const)('checks a rate of %s %s', (remunerationKind, rate, messages) => {
    const result = offerFormSchema(options.titleTypes).safeParse({
      ...offerValues(offer),
      remunerationKind,
      rate,
    });

    expect(result.error?.issues.map(({ message }) => message) ?? []).toEqual(
      messages,
    );
  });

  it('sends a negative rate over an index as a fraction and reads it back', () => {
    const values = {
      ...offerValues(offer),
      remunerationKind: 'IPCA_PLUS' as const,
      rate: '-1,58',
    };
    const { remunerationTerms } = toOfferInput(values);

    expect(remunerationTerms).toEqual({ kind: 'IPCA_PLUS', rate: '-0.0158' });
    expect(offerValues({ ...offer, remunerationTerms }).rate).toBe('-1,58');
  });

  it('rejects a maturity outside the years the page accepts', () => {
    const year = Number(todayInSaoPaulo().slice(0, 4));
    const result = offerFormSchema(options.titleTypes).safeParse({
      ...offerValues(offer),
      maturityDate: `${year + 101}-01-02`,
    });

    expect(result.error?.issues).toEqual([
      expect.objectContaining({
        path: ['maturityDate'],
        message: `Use datas entre 01/01/${year - 100} e 31/12/${year + 100}.`,
      }),
    ]);
  });
});

describe('changesOfferTerms', () => {
  it('is false for details only, however typed', () => {
    expect(
      changesOfferTerms(offer, {
        ...offerValues(offer),
        name: 'Outro nome',
        issuerName: '',
        redemptionKind: 'AT_MATURITY',
        rate: '110,00',
      }),
    ).toBe(false);
  });

  it('is true when the maturity or the remuneration changes', () => {
    const values = offerValues(offer);
    expect(
      changesOfferTerms(offer, { ...values, maturityDate: '2029-01-02' }),
    ).toBe(true);
    expect(changesOfferTerms(offer, { ...values, rate: '112' })).toBe(true);
  });

  it('is true while the rate is not a valid number yet', () => {
    expect(
      changesOfferTerms(offer, { ...offerValues(offer), rate: '1,' }),
    ).toBe(true);
  });
});
