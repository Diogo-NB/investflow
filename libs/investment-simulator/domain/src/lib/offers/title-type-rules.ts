import { CalendarDate, Rate } from '@investflow/shared-domain';
import {
  FlatIncomeTaxFromInvestmentDatePolicy,
  IncomeTaxPolicy,
  RegressiveIncomeTaxPolicy,
} from '../taxes/income-tax-policy.domain-service';
import { ETitleType } from './title-type.enum';

export interface TitleTypeRules {
  // Identifies the calendar, formulas and taxes that produce the figures, so
  // recorded calculations report being outdated. Change it only for the
  // investment dates whose figures change.
  methodologyVersionFor(investmentDate: CalendarDate): string;
  // Regulated minimum time from investment to maturity, when there is one.
  readonly minimumTermMonths: number | null;
  // Income tax on an individual's earnings.
  readonly incomeTax: IncomeTaxPolicy;
}

const regressiveIncomeTax = new RegressiveIncomeTaxPolicy();

export const LCI_LCA_TAXED_FROM = CalendarDate.of('2027-01-01');

// Lei nº 15.588/2026, arts. 36 and 38: 5% on titles issued and paid in from
// 2027; earlier ones keep the exemption of Lei nº 11.033/2004, art. 3º, II. A
// simulation buys the title at issue, so its investment date decides.
const lciLcaIncomeTax = new FlatIncomeTaxFromInvestmentDatePolicy(
  Rate.of('0.05'),
  LCI_LCA_TAXED_FROM,
);

const lciLcaVersion =
  (exempt: string, taxed: string) => (investmentDate: CalendarDate) =>
    investmentDate.isBefore(LCI_LCA_TAXED_FROM) ? exempt : taxed;

// LCI and LCA also have the CMN minimum maturity for titles not updated by a
// price index: Resolução CMN nº 5.215/2025 cut it from 9 to 6 months.
export const TITLE_TYPE_RULES: Readonly<Record<ETitleType, TitleTypeRules>> = {
  [ETitleType.CDB]: {
    methodologyVersionFor: () => 'cdb-252-v1',
    minimumTermMonths: null,
    incomeTax: regressiveIncomeTax,
  },
  [ETitleType.LCI]: {
    methodologyVersionFor: lciLcaVersion('lci-252-v1', 'lci-252-v2'),
    minimumTermMonths: 6,
    incomeTax: lciLcaIncomeTax,
  },
  [ETitleType.LCA]: {
    methodologyVersionFor: lciLcaVersion('lca-252-v1', 'lca-252-v2'),
    minimumTermMonths: 6,
    incomeTax: lciLcaIncomeTax,
  },
};
