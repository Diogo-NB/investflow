import { CalendarDate, Rate } from '@investflow/shared-domain';
import {
  FlatIncomeTaxFromInvestmentDatePolicy,
  IncomeTaxPolicy,
  RegressiveIncomeTaxPolicy,
} from '../taxes/income-tax-policy.domain-service';
import { MinimumTerm } from './minimum-term.vo';
import { ETitleType } from './title-type.enum';

export interface TitleTypeRules {
  // Identifies the calendar, formulas and taxes that produce the figures, so
  // recorded calculations report being outdated. Change it only for the
  // investment dates whose figures change.
  methodologyVersionFor(investmentDate: CalendarDate): string;
  // Regulated minimum time from investment to maturity.
  readonly minimumTerm: MinimumTerm;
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

// Minimum terms: Resoluções CMN nº 4.410 (LCI) and nº 5.006 (LCA), whose 6
// months without a price index come from nº 5.215/2025; a CDB updated every month
// by a price index needs a year.
export const TITLE_TYPE_RULES: Readonly<Record<ETitleType, TitleTypeRules>> = {
  [ETitleType.CDB]: {
    methodologyVersionFor: () => 'cdb-252-v1',
    minimumTerm: MinimumTerm.of({
      standardMonths: null,
      monthlyIndexationMonths: 12,
    }),
    incomeTax: regressiveIncomeTax,
  },
  [ETitleType.LCI]: {
    methodologyVersionFor: lciLcaVersion('lci-252-v1', 'lci-252-v2'),
    minimumTerm: MinimumTerm.of({
      standardMonths: 6,
      monthlyIndexationMonths: 36,
    }),
    incomeTax: lciLcaIncomeTax,
  },
  [ETitleType.LCA]: {
    methodologyVersionFor: lciLcaVersion('lca-252-v1', 'lca-252-v2'),
    minimumTerm: MinimumTerm.of({
      standardMonths: 6,
      monthlyIndexationMonths: 12,
    }),
    incomeTax: lciLcaIncomeTax,
  },
};
