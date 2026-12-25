import { CalendarDate, Money, Rate } from '@investflow/shared-domain';
import { EEconomicIndex } from '../index-histories/economic-index.enum';
import { CustodyFeePolicy } from '../custody/custody-fee-policy.domain-service';
import {
  FlatIncomeTaxFromInvestmentDatePolicy,
  IncomeTaxPolicy,
  RegressiveIncomeTaxPolicy,
} from '../taxes/income-tax-policy.domain-service';
import { MinimumTerm } from './minimum-term.vo';
import type { RedemptionKind } from './terms/redemption/redemption-terms.vo';
import { EIndexedRemunerationForm } from './terms/remuneration/remuneration-terms.vo';
import { TitleRemunerations } from './title-remunerations.vo';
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
  readonly remunerations: TitleRemunerations;
  readonly redemptionKinds: readonly RedemptionKind[];
  // Whether a title can mature on a weekend or holiday, which pays it on the
  // next business day.
  readonly canMatureOnNonBusinessDay: boolean;
  // The only issuer of the title; null when several issue it.
  readonly fixedIssuerName: string | null;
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

// What CDB, LCI and LCA share: any bank issues them, on whatever terms it wants.
const bankTitle = {
  remunerations: TitleRemunerations.unrestricted(),
  redemptionKinds: ['AT_MATURITY', 'DAILY'],
  canMatureOnNonBusinessDay: false,
  fixedIssuerName: null,
} as const satisfies Partial<TitleTypeRules>;

// B3's fee for keeping Tesouro Direto bonds, charged only at maturity since
// 2024-12-31 (Ofício Circular 014/2024-VPC). B3 exempts an investor's first
// R$ 10,000 in Tesouro Selic; each simulation is taken as the only one.
const b3CustodyFee = (exemptBalance: string) =>
  new CustodyFeePolicy({
    annualRate: Rate.of('0.002'),
    exemptBalance: Money.of(exemptBalance),
  });

// Minimum terms: Resoluções CMN nº 4.410 (LCI) and nº 5.006 (LCA), whose 6
// months without a price index come from nº 5.215/2025; a CDB updated every month
// by a price index needs a year.
export const TITLE_TYPE_RULES: Readonly<Record<ETitleType, TitleTypeRules>> = {
  [ETitleType.CDB]: {
    ...bankTitle,
    methodologyVersionFor: () => 'cdb-252-v1',
    minimumTerm: MinimumTerm.of({
      standardMonths: null,
      monthlyIndexationMonths: 12,
    }),
    incomeTax: regressiveIncomeTax,
  },
  [ETitleType.LCI]: {
    ...bankTitle,
    methodologyVersionFor: lciLcaVersion('lci-252-v1', 'lci-252-v2'),
    minimumTerm: MinimumTerm.of({
      standardMonths: 6,
      monthlyIndexationMonths: 36,
    }),
    incomeTax: lciLcaIncomeTax,
  },
  [ETitleType.LCA]: {
    ...bankTitle,
    methodologyVersionFor: lciLcaVersion('lca-252-v1', 'lca-252-v2'),
    minimumTerm: MinimumTerm.of({
      standardMonths: 6,
      monthlyIndexationMonths: 12,
    }),
    incomeTax: lciLcaIncomeTax,
  },
  // The bonds without semiannual interest. Every one on sale matures on the
  // day given here.
  [ETitleType.TREASURY_BOND]: {
    methodologyVersionFor: () => 'treasury-bond-252-v1',
    minimumTerm: MinimumTerm.of({
      standardMonths: null,
      monthlyIndexationMonths: null,
    }),
    incomeTax: regressiveIncomeTax,
    remunerations: TitleRemunerations.of([
      // Tesouro Prefixado.
      { basis: null, maturityDay: 1, custodyFee: b3CustodyFee('0') },
      // Tesouro Selic.
      {
        basis: {
          index: EEconomicIndex.SELIC,
          form: EIndexedRemunerationForm.INDEX_PLUS_RATE,
        },
        maturityDay: 1,
        custodyFee: b3CustodyFee('10000'),
      },
      // Tesouro IPCA+.
      {
        basis: {
          index: EEconomicIndex.IPCA,
          form: EIndexedRemunerationForm.INDEX_PLUS_RATE,
        },
        maturityDay: 15,
        custodyFee: b3CustodyFee('0'),
      },
    ]),
    redemptionKinds: ['DAILY'],
    canMatureOnNonBusinessDay: true,
    fixedIssuerName: 'Tesouro Nacional',
  },
};
