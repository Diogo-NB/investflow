import {
  issuerAndNameLabel,
  offerTermsLabel,
  remunerationLabel,
} from './offer-terms';

it('labels each remuneration with its own unit', () => {
  expect(remunerationLabel({ kind: 'CDI_PERCENTAGE', rate: '1.1' })).toBe(
    '110% do CDI',
  );
  expect(remunerationLabel({ kind: 'SELIC_PERCENTAGE', rate: '1' })).toBe(
    '100% da SELIC',
  );
  expect(remunerationLabel({ kind: 'PREFIXED', rate: '0.125' })).toBe(
    '12,5% a.a.',
  );
  expect(remunerationLabel({ kind: 'CDI_PLUS', rate: '0.015' })).toBe(
    'CDI + 1,5% a.a.',
  );
  expect(remunerationLabel({ kind: 'IPCA_PLUS', rate: '0.06' })).toBe(
    'IPCA + 6% a.a.',
  );
  expect(remunerationLabel({ kind: 'SELIC_PLUS', rate: '0' })).toBe(
    'SELIC + 0% a.a.',
  );
  expect(remunerationLabel({ kind: 'IPCA_PLUS', rate: '-0.0158' })).toBe(
    'IPCA − 1,58% a.a.',
  );
});

it('labels an offer by its title type and remuneration', () => {
  expect(
    offerTermsLabel({
      titleType: 'LCI',
      remunerationTerms: { kind: 'CDI_PERCENTAGE', rate: '0.95' },
      maturityDate: '2028-12-29',
    }),
  ).toBe('LCI 95% do CDI');
  expect(
    offerTermsLabel({
      titleType: 'TREASURY_BOND',
      remunerationTerms: { kind: 'IPCA_PLUS', rate: '0.0743' },
      maturityDate: '2032-08-15',
    }),
  ).toBe('Tesouro IPCA+ 2032 · IPCA + 7,43% a.a.');
});

it('joins the issuer and the optional name', () => {
  expect(issuerAndNameLabel({ issuerName: 'Banco', name: 'Reserva' })).toBe(
    'Banco · Reserva',
  );
  expect(issuerAndNameLabel({ issuerName: null, name: null })).toBe(
    'Sem emissor',
  );
});
