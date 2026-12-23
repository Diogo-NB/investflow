import { EEconomicIndex } from '@investflow/investment-simulator-domain';

// Frozen copy of what the Banco Central published (SGS 433) from 2023-01, a
// year before the CDI and SELIC curves start since contracts apply the IPCA of
// earlier months, through 2026-10. The run needs no network access and
// reviewers see exactly what it writes. SGS publishes percentages; curves store
// fractions (0.53 is 0.0053).
const intervals = [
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
];

export const ipcaSystemCurve = {
  index: EEconomicIndex.IPCA,
  name: 'IPCA',
  description:
    'Variação mensal do IPCA desde janeiro de 2023, publicada pelo Banco Central (série SGS 433). Depois do último mês, a última variação é mantida.',
  intervals,
};
