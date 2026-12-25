import { Rate } from '@investflow/shared-domain';
import { EEconomicIndex } from '../../../../index-histories/economic-index.enum';
import { AnnualSpread } from '../annual-spread.vo';
import {
  EIndexedRemunerationForm,
  FixedRateRemuneration,
  IndexedRemuneration,
} from '../remuneration-terms.vo';

export const fixedRate = (rate = '0.12') =>
  FixedRateRemuneration.create(Rate.of(rate));

export const percentageOf = (index: EEconomicIndex, rate = '1') =>
  IndexedRemuneration.create({
    index,
    form: EIndexedRemunerationForm.INDEX_PERCENTAGE,
    rate: Rate.of(rate),
  });

export const indexPlus = (index: EEconomicIndex, rate = '0.06') =>
  IndexedRemuneration.create({
    index,
    form: EIndexedRemunerationForm.INDEX_PLUS_RATE,
    rate: AnnualSpread.of(rate),
  });
