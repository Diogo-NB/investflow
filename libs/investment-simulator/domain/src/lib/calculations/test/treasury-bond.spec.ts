import {
  CalendarDate,
  CalendarDateRange,
  Money,
} from '@investflow/shared-domain';
import { IndexValueInterval } from '../../index-histories/index-value-interval.vo';
import { EEconomicIndex } from '../../index-histories/economic-index.enum';
import { IndexValue } from '../../index-histories/index-value.vo';
import {
  IndexValuesUsedBuilder,
  type PublishedIndexIntervals,
} from '../../index-values-used/index-values-used-builder.domain-service';
import type { RemunerationTerms } from '../../offers/terms/remuneration/remuneration-terms.vo';
import {
  fixedRate,
  indexPlus,
  percentageOf,
} from '../../offers/terms/remuneration/test/remuneration-fixture';
import { ETitleType } from '../../offers/title-type.enum';
import { InvestmentCalculator } from '../investment-calculator.domain-service';
import { InvestmentScenario } from '../investment-scenario.vo';

const { SELIC, IPCA } = EEconomicIndex;

function publishedValues(
  index: EEconomicIndex,
  intervals: readonly (readonly [string, string, string])[],
): PublishedIndexIntervals {
  return {
    index,
    intervals: intervals.map(([start, end, value]) =>
      IndexValueInterval.create(
        CalendarDateRange.of(CalendarDate.of(start), CalendarDate.of(end)),
        IndexValue.of(value),
      ),
    ),
  };
}

// Effective Selic, series 1178 of the Banco Central.
const selic = publishedValues(SELIC, [
  ['2024-01-02', '2024-01-31', '0.1165'],
  ['2024-02-01', '2024-03-20', '0.1115'],
  ['2024-03-21', '2024-05-08', '0.1065'],
  ['2024-05-09', '2024-09-18', '0.1040'],
  ['2024-09-19', '2024-11-06', '0.1065'],
  ['2024-11-07', '2024-12-11', '0.1115'],
  ['2024-12-12', '2025-01-29', '0.1215'],
  ['2025-01-30', '2025-02-28', '0.1315'],
]);

// IPCA of each month since July 2023, series 433, in basis points.
const ipca = publishedValues(
  IPCA,
  [
    12, 23, 26, 24, 28, 56, 42, 83, 16, 38, 46, 21, 38, -2, 44, 56, 39, 52, 16,
    131, 56, 43, 26, 24, 26, -11, 48, 9, 18, 33, 33, 70, 88, 67, 58, 16, 7,
  ].map((basisPoints, month) => {
    const start = CalendarDate.of('2023-07-01').addMonths(month);
    return [
      start.toIsoString(),
      start.addMonths(1).addDays(-1).toIsoString(),
      String(basisPoints / 10_000),
    ] as const;
  }),
);

function calculate({
  remuneration,
  principal,
  investmentDate,
  maturityDate,
  published = null,
  titleType = ETitleType.TREASURY_BOND,
}: {
  remuneration: RemunerationTerms;
  principal: string;
  investmentDate: string;
  maturityDate: string;
  published?: PublishedIndexIntervals | null;
  titleType?: ETitleType;
}) {
  const scenario = InvestmentScenario.create({
    principal: Money.of(principal),
    investmentDate: CalendarDate.of(investmentDate),
    maturityDate: CalendarDate.of(maturityDate),
    titleType,
    remuneration,
    indexValues:
      published &&
      IndexValuesUsedBuilder.build(published, {
        index: published.index,
        steps: [],
      }),
  });
  return new InvestmentCalculator().calculate(scenario.value).value;
}

type Calculation = Parameters<typeof calculate>[0];

const figures = (calculation: Calculation) => {
  const { term, gross, taxes, custodyFee, net } = calculate(calculation);
  return [
    term.paymentDate.toIsoString(),
    ...[
      gross.finalBalance,
      taxes.iof.amount,
      taxes.incomeTax.amount,
      custodyFee,
      net.finalBalance,
    ].map(({ amount }) => amount.toFixed(2)),
  ];
};

const TAX_FREE_IOF = '0.00';

describe('Tesouro Direto', () => {
  it.each<[string, Calculation, string[]]>([
    [
      'a Prefixado that matures on New Year',
      {
        remuneration: fixedRate('0.0968'),
        principal: '10000',
        investmentDate: '2024-01-16',
        maturityDate: '2026-01-01',
      },
      ['2026-01-02', '11990.07', TAX_FREE_IOF, '348.26', '43.08', '11598.72'],
    ],
    // 720 days to maturity, 721 to payment: taxed at 15%.
    [
      'an income tax bracket reached between maturity and payment',
      {
        remuneration: fixedRate('0.0968'),
        principal: '10000',
        investmentDate: '2024-01-12',
        maturityDate: '2026-01-01',
      },
      ['2026-01-02', '11998.87', TAX_FREE_IOF, '299.83', '43.27', '11655.76'],
    ],
    // 29 days to maturity, 30 to payment.
    [
      'an IOF exemption reached between maturity and payment',
      {
        remuneration: fixedRate('0.0968'),
        principal: '10000',
        investmentDate: '2025-12-03',
        maturityDate: '2026-01-01',
      },
      ['2026-01-02', '10073.60', TAX_FREE_IOF, '16.56', '1.59', '10055.45'],
    ],
    [
      'an IPCA+ bought at the price of one bond',
      {
        remuneration: indexPlus(IPCA, '0.0672'),
        principal: '3870.68',
        investmentDate: '2023-08-15',
        maturityDate: '2024-08-15',
        published: ipca,
      },
      ['2024-08-15', '4315.49', TAX_FREE_IOF, '77.84', '8.14', '4229.51'],
    ],
    [
      'an IPCA+ that matures on a Saturday',
      {
        remuneration: indexPlus(IPCA, '0.06'),
        principal: '10000',
        investmentDate: '2024-03-20',
        maturityDate: '2026-08-15',
        published: ipca,
      },
      ['2026-08-17', '12842.30', TAX_FREE_IOF, '426.34', '54.59', '12361.36'],
    ],
    [
      'an IPCA+ sold below the IPCA',
      {
        remuneration: indexPlus(IPCA, '-0.005'),
        principal: '10000',
        investmentDate: '2024-03-20',
        maturityDate: '2026-08-15',
        published: ipca,
      },
      ['2026-08-17', '11029.43', TAX_FREE_IOF, '154.41', '50.47', '10824.55'],
    ],
    [
      'a Selic that matures on the Saturday before Carnival',
      {
        remuneration: indexPlus(SELIC, '0.001'),
        principal: '10000',
        investmentDate: '2024-01-02',
        maturityDate: '2025-03-01',
        published: selic,
      },
      ['2025-03-05', '11323.53', TAX_FREE_IOF, '231.62', '1.49', '11090.42'],
    ],
    [
      'a Selic above its exempt balance',
      {
        remuneration: indexPlus(SELIC, '0.001'),
        principal: '50000',
        investmentDate: '2024-01-02',
        maturityDate: '2025-03-01',
        published: selic,
      },
      ['2025-03-05', '56617.66', TAX_FREE_IOF, '1158.09', '101.12', '55358.45'],
    ],
    [
      'a Selic that outgrows its exempt balance',
      {
        remuneration: indexPlus(SELIC, '0.001'),
        principal: '9000',
        investmentDate: '2024-01-02',
        maturityDate: '2025-03-01',
        published: selic,
      },
      ['2025-03-05', '10191.18', TAX_FREE_IOF, '208.46', '0.03', '9982.69'],
    ],
    [
      'a Selic within its exempt balance',
      {
        remuneration: indexPlus(SELIC, '0.001'),
        principal: '5000',
        investmentDate: '2024-01-02',
        maturityDate: '2025-03-01',
        published: selic,
      },
      ['2025-03-05', '5661.77', TAX_FREE_IOF, '115.81', '0.00', '5545.96'],
    ],
    [
      'a Selic sold below the Selic',
      {
        remuneration: indexPlus(SELIC, '-0.0001'),
        principal: '10000',
        investmentDate: '2024-07-02',
        maturityDate: '2025-03-01',
        published: selic,
      },
      ['2025-03-05', '10744.59', TAX_FREE_IOF, '148.92', '0.48', '10595.19'],
    ],
  ])('calculates %s', (_, calculation, expected) => {
    expect(figures(calculation)).toEqual(expected);
  });

  // The Treasury redeems a Prefixado for R$ 1,000.00, and paid R$ 4,315.50 for
  // the IPCA+ of 2024.
  it('redeems a bond for its official value, to the cent', () => {
    const prefixado = calculate({
      remuneration: fixedRate('0.0968'),
      principal: '834.02',
      investmentDate: '2024-01-16',
      maturityDate: '2026-01-01',
    });
    const ipcaPlus = calculate({
      remuneration: indexPlus(IPCA, '0.0672'),
      principal: '3870.68',
      investmentDate: '2023-08-15',
      maturityDate: '2024-08-15',
      published: ipca,
    });
    expect(
      prefixado.gross.finalBalance.amount.minus('1000').abs().lt('0.011'),
    ).toBe(true);
    expect(
      ipcaPlus.gross.finalBalance.amount.minus('4315.50').abs().lt('0.012'),
    ).toBe(true);
  });

  it('earns nothing between maturity and payment', () => {
    // Paid on 2026-01-02 as well, with the same business days to accrue.
    const bond = calculate({
      remuneration: fixedRate(),
      principal: '10000',
      investmentDate: '2025-12-01',
      maturityDate: '2026-01-01',
    });
    const cdb = calculate({
      remuneration: fixedRate(),
      principal: '10000',
      investmentDate: '2025-12-01',
      maturityDate: '2026-01-02',
      titleType: ETitleType.CDB,
    });

    expect(bond.gross.equals(cdb.gross)).toBe(true);
    expect(cdb.custodyFee.isZero).toBe(true);
  });

  it('grows with the Selic alone when nothing is paid over it', () => {
    const investment = {
      principal: '10000',
      investmentDate: '2024-01-02',
      maturityDate: '2025-02-03',
      published: selic,
    };
    const bond = calculate({
      ...investment,
      remuneration: indexPlus(SELIC, '0'),
    });
    const cdb = calculate({
      ...investment,
      remuneration: percentageOf(SELIC, '1'),
      titleType: ETitleType.CDB,
    });

    expect(
      bond.gross.finalBalance.amount
        .minus(cdb.gross.finalBalance.amount)
        .abs()
        .lt('1e-12'),
    ).toBe(true);
  });
});
