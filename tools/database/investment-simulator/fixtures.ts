// The last business day of 2028, so offers calculate without edits.
const offerDefaults = {
  maturityDate: '2028-12-29',
  issuerName: 'Banco Local',
} as const;

// Each is a system offer.
export const offers = [
  {
    ...offerDefaults,
    titleType: 'CDB',
    redemptionTerms: { kind: 'DAILY' },
    remunerationTerms: { kind: 'CDI_PERCENTAGE', rate: '1.10' },
  },
  {
    ...offerDefaults,
    titleType: 'CDB',
    redemptionTerms: { kind: 'DAILY' },
    remunerationTerms: { kind: 'SELIC_PERCENTAGE', rate: '1.00' },
  },
  {
    ...offerDefaults,
    titleType: 'LCI',
    redemptionTerms: { kind: 'AT_MATURITY' },
    remunerationTerms: { kind: 'PREFIXED', rate: '0.12' },
  },
  {
    ...offerDefaults,
    titleType: 'LCI',
    redemptionTerms: { kind: 'AT_MATURITY' },
    remunerationTerms: { kind: 'CDI_PERCENTAGE', rate: '0.95' },
  },
  {
    ...offerDefaults,
    titleType: 'LCA',
    redemptionTerms: { kind: 'AT_MATURITY' },
    remunerationTerms: { kind: 'CDI_PERCENTAGE', rate: '0.93' },
  },
  {
    ...offerDefaults,
    titleType: 'LCA',
    redemptionTerms: { kind: 'AT_MATURITY' },
    remunerationTerms: { kind: 'IPCA_PLUS', rate: '0.06' },
  },
  // Production has no system offer of the Tesouro Direto: everyone lists those,
  // and a release before it could not read them after a rollback.
  {
    titleType: 'TREASURY_BOND',
    issuerName: 'Tesouro Nacional',
    maturityDate: '2032-08-15',
    redemptionTerms: { kind: 'DAILY' },
    remunerationTerms: { kind: 'IPCA_PLUS', rate: '0.0743' },
  },
] as const;

// The annual rate the Banco Central published for each business day, the same for
// the CDI (SGS 4389) and the SELIC (SGS 1178), without the days that repeat it:
// they continue the migration's first value, of 2 January 2024. The last date is
// where a first import with --start-date=2026-10-31 continues.
export const publishedAnnualRates = [
  { referenceDate: '2024-02-01', value: '0.1115' },
  { referenceDate: '2024-03-21', value: '0.1065' },
  { referenceDate: '2024-05-09', value: '0.104' },
  { referenceDate: '2024-09-19', value: '0.1065' },
  { referenceDate: '2024-11-07', value: '0.1115' },
  { referenceDate: '2024-12-12', value: '0.1215' },
  { referenceDate: '2025-01-30', value: '0.1315' },
  { referenceDate: '2025-03-20', value: '0.1415' },
  { referenceDate: '2025-05-08', value: '0.1465' },
  { referenceDate: '2025-06-20', value: '0.149' },
  { referenceDate: '2026-03-19', value: '0.1465' },
  { referenceDate: '2026-04-30', value: '0.144' },
  { referenceDate: '2026-06-18', value: '0.1415' },
  { referenceDate: '2026-08-06', value: '0.139' },
  { referenceDate: '2026-09-17', value: '0.1365' },
  { referenceDate: '2026-10-30', value: '0.1365' },
] as const;
