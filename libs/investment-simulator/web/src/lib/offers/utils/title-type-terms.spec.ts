import { options } from '../../testing/simulator-fixtures';
import { termsForTitleType } from './title-type-terms';

const { titleTypes } = options;

const cdb = {
  titleType: 'CDB',
  issuerName: 'Banco Local',
  remunerationKind: 'CDI_PERCENTAGE',
  rate: '110',
  redemptionKind: 'AT_MATURITY',
} as const;

describe('termsForTitleType', () => {
  it('replaces what a bond of the Tesouro Direto is not sold with', () => {
    expect(termsForTitleType(cdb, 'TREASURY_BOND', titleTypes)).toEqual({
      titleType: 'TREASURY_BOND',
      issuerName: 'Tesouro Nacional',
      remunerationKind: 'PREFIXED',
      rate: '',
      redemptionKind: 'DAILY',
    });
  });

  it('keeps the terms both titles are sold with', () => {
    const ipca = { ...cdb, remunerationKind: 'IPCA_PLUS', rate: '6' } as const;

    expect(termsForTitleType(ipca, 'TREASURY_BOND', titleTypes)).toMatchObject({
      remunerationKind: 'IPCA_PLUS',
      rate: '6',
    });
    expect(termsForTitleType(cdb, 'LCI', titleTypes)).toEqual({
      ...cdb,
      titleType: 'LCI',
    });
  });

  it('leaves the issuer of the Tesouro Direto behind', () => {
    const bond = termsForTitleType(cdb, 'TREASURY_BOND', titleTypes);

    expect(termsForTitleType(bond, 'CDB', titleTypes).issuerName).toBe('');
  });
});
