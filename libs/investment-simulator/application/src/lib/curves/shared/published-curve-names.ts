import { EEconomicIndex } from '@investflow/investment-simulator-domain';

// Other system curves of the same index may exist, so the name is part of the
// identity of the curve that follows the Banco Central's values and surveys.
export const PUBLISHED_CURVE_NAMES: Readonly<Record<EEconomicIndex, string>> = {
  [EEconomicIndex.CDI]: 'CDI',
  [EEconomicIndex.SELIC]: 'SELIC',
  [EEconomicIndex.IPCA]: 'IPCA',
};
