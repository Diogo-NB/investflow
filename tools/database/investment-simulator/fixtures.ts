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
] as const;

// Snapshot as of 2026-10-05, except the published IPCA; seeding never fetches
// market data.
// Effective SELIC and DI: https://www.anbima.com.br/informacoes/indicadores/
// August 2026 trailing IPCA: https://www.ibge.gov.br/explica/inflacao.php
const curveRange = { startDate: '2024-01-01', endDate: '2028-12-31' };

// What the Banco Central published (SGS 433), one month per row unless repeated.
const publishedIpcaIntervals = [
  { startDate: '2023-01-01', endDate: '2023-01-31', value: '0.0053' },
  { startDate: '2023-02-01', endDate: '2023-02-28', value: '0.0084' },
  { startDate: '2023-03-01', endDate: '2023-03-31', value: '0.0071' },
  { startDate: '2023-04-01', endDate: '2023-04-30', value: '0.0061' },
  { startDate: '2023-05-01', endDate: '2023-05-31', value: '0.0023' },
  { startDate: '2023-06-01', endDate: '2023-06-30', value: '-0.0008' },
  { startDate: '2023-07-01', endDate: '2023-07-31', value: '0.0012' },
  { startDate: '2023-08-01', endDate: '2023-08-31', value: '0.0023' },
  { startDate: '2023-09-01', endDate: '2023-09-30', value: '0.0026' },
  { startDate: '2023-10-01', endDate: '2023-10-31', value: '0.0024' },
  { startDate: '2023-11-01', endDate: '2023-11-30', value: '0.0028' },
  { startDate: '2023-12-01', endDate: '2023-12-31', value: '0.0056' },
  { startDate: '2024-01-01', endDate: '2024-01-31', value: '0.0042' },
  { startDate: '2024-02-01', endDate: '2024-02-29', value: '0.0083' },
  { startDate: '2024-03-01', endDate: '2024-03-31', value: '0.0016' },
  { startDate: '2024-04-01', endDate: '2024-04-30', value: '0.0038' },
  { startDate: '2024-05-01', endDate: '2024-05-31', value: '0.0046' },
  { startDate: '2024-06-01', endDate: '2024-06-30', value: '0.0021' },
  { startDate: '2024-07-01', endDate: '2024-07-31', value: '0.0038' },
  { startDate: '2024-08-01', endDate: '2024-08-31', value: '-0.0002' },
  { startDate: '2024-09-01', endDate: '2024-09-30', value: '0.0044' },
  { startDate: '2024-10-01', endDate: '2024-10-31', value: '0.0056' },
  { startDate: '2024-11-01', endDate: '2024-11-30', value: '0.0039' },
  { startDate: '2024-12-01', endDate: '2024-12-31', value: '0.0052' },
  { startDate: '2025-01-01', endDate: '2025-01-31', value: '0.0016' },
  { startDate: '2025-02-01', endDate: '2025-02-28', value: '0.0131' },
  { startDate: '2025-03-01', endDate: '2025-03-31', value: '0.0056' },
  { startDate: '2025-04-01', endDate: '2025-04-30', value: '0.0043' },
  { startDate: '2025-05-01', endDate: '2025-05-31', value: '0.0026' },
  { startDate: '2025-06-01', endDate: '2025-06-30', value: '0.0024' },
  { startDate: '2025-07-01', endDate: '2025-07-31', value: '0.0026' },
  { startDate: '2025-08-01', endDate: '2025-08-31', value: '-0.0011' },
  { startDate: '2025-09-01', endDate: '2025-09-30', value: '0.0048' },
  { startDate: '2025-10-01', endDate: '2025-10-31', value: '0.0009' },
  { startDate: '2025-11-01', endDate: '2025-11-30', value: '0.0018' },
  { startDate: '2025-12-01', endDate: '2026-01-31', value: '0.0033' },
  { startDate: '2026-02-01', endDate: '2026-02-28', value: '0.007' },
  { startDate: '2026-03-01', endDate: '2026-03-31', value: '0.0088' },
  { startDate: '2026-04-01', endDate: '2026-04-30', value: '0.0067' },
  { startDate: '2026-05-01', endDate: '2026-05-31', value: '0.0058' },
  { startDate: '2026-06-01', endDate: '2026-06-30', value: '0.0016' },
  { startDate: '2026-07-01', endDate: '2026-07-31', value: '0.0007' },
  { startDate: '2026-08-01', endDate: '2026-08-31', value: '-0.0032' },
  { startDate: '2026-09-01', endDate: '2026-09-30', value: '0.0082' },
  { startDate: '2026-10-01', endDate: '2026-10-31', value: '0.0014' },
] as const;

// Each is a system curve.
export const curves = [
  // The curves the index values importer keeps current, ending where a first
  // import continues, as in production: with --start-date=2026-10-31 for CDI and
  // SELIC, and 2023-01-01 for IPCA, whose series starts with the curve.
  {
    index: 'CDI',
    name: 'CDI',
    description: 'Local fixture: the curve the Banco Central import updates.',
    intervals: [
      { startDate: '2026-09-17', endDate: '2026-10-30', value: '0.1365' },
    ],
  },
  {
    index: 'SELIC',
    name: 'SELIC',
    description: 'Local fixture: the curve the Banco Central import updates.',
    intervals: [
      { startDate: '2026-09-17', endDate: '2026-10-30', value: '0.1365' },
    ],
  },
  {
    index: 'IPCA',
    name: 'IPCA',
    description: 'Local fixture: the curve the Banco Central import updates.',
    intervals: publishedIpcaIntervals,
  },
  {
    index: 'CDI',
    name: 'CDI Local',
    description:
      'Local fixture: DI-B3 at 13.65% annually (252-day basis), reported by ANBIMA on 2026-10-05; held constant for 2024–2028.',
    intervals: [{ ...curveRange, value: '0.1365' }],
  },
  {
    index: 'SELIC',
    name: 'SELIC Local',
    description:
      'Local fixture: effective SELIC at 13.65% annually (252-day basis), reported by ANBIMA on 2026-10-05; held constant for 2024–2028.',
    intervals: [{ ...curveRange, value: '0.1365' }],
  },
  {
    index: 'IPCA',
    name: 'IPCA Local',
    description:
      'Local fixture: August 2026 IPCA at 4.22% over 12 months, published on 2026-09-11 and available as of 2026-10-05; monthly equivalent (1.0422)^(1/12) - 1 repeated for every month in 2024–2028.',
    // (1.0422)^(1/12) - 1, rounded to the database's 30 decimal places.
    intervals: [{ ...curveRange, value: '0.003450427692416233215455407623' }],
  },
] as const;
