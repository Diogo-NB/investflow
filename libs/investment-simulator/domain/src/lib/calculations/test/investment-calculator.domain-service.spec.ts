import {
  CalendarDate,
  CalendarDateRange,
  EAppErrorCode,
  Money,
  UtcInstant,
  BusinessDayCalendar,
} from '@investflow/shared-domain';
import { EEconomicIndex } from '../../curves/economic-index.enum';
import { Curve } from '../../curves/curve.aggregate';
import { CurveInterval } from '../../curves/curve-interval.vo';
import { IndexValue } from '../../curves/index-value.vo';
import {
  fixedRate,
  indexPlus,
  percentageOf,
} from '../../offers/terms/remuneration/test/remuneration-fixture';
import type { RemunerationTerms } from '../../offers/terms/remuneration/remuneration-terms.vo';
import { ETitleType } from '../../offers/title-type.enum';
import { InvestmentCalculationError } from '../investment-calculation.error';
import { InvestmentCalculator } from '../investment-calculator.domain-service';
import { InvestmentScenario } from '../investment-scenario.vo';
import { SimulationComparison } from '../../simulation-comparisons/simulation-comparison.vo';
import {
  comparedResult,
  comparedSimulation,
} from '../../simulation-comparisons/test/compared-simulation-fixture';
import Decimal from 'decimal.js';

const calculator = new InvestmentCalculator();

function scenario(
  options: {
    remuneration?: RemunerationTerms;
    start?: string;
    end?: string;
    titleType?: ETitleType;
    principal?: string;
    curve?: Curve | null;
  } = {},
) {
  return InvestmentScenario.create({
    principal: Money.of(options.principal ?? '1000'),
    investmentDate: CalendarDate.of(options.start ?? '2026-01-02'),
    maturityDate: CalendarDate.of(options.end ?? '2026-01-06'),
    titleType: options.titleType ?? ETitleType.CDB,
    remuneration: options.remuneration ?? fixedRate(),
    curve: options.curve ?? null,
  }).value;
}

function curve(
  index: EEconomicIndex,
  intervals: readonly [string, string, string][] = [
    ['2026-01-02', '2026-01-05', '0.12'],
  ],
) {
  return Curve.create(
    {
      ownerId: null,
      name: 'Scenario',
      index,
      intervals: intervals.map(([start, end, rate]) =>
        CurveInterval.create(
          CalendarDateRange.of(CalendarDate.of(start), CalendarDate.of(end)),
          IndexValue.of(rate),
        ),
      ),
    },
    UtcInstant.ofIso('2026-01-01T00:00:00Z'),
  ).value;
}

// The variation published for each month since January 2024, in percent.
const PUBLISHED_IPCA = [
  '0.42',
  '0.83',
  '0.16',
  '0.38',
  '0.46',
  '0.21',
  '0.38',
  '-0.02',
  '0.44',
  '0.56',
  '0.39',
  '0.52',
  '0.16',
  '1.31',
  '0.56',
  '0.43',
  '0.26',
  '0.24',
  '0.26',
  '-0.11',
  '0.48',
  '0.09',
  '0.18',
  '0.33',
  '0.33',
  '0.70',
  '0.88',
  '0.67',
  '0.58',
  '0.16',
  '0.07',
  '-0.32',
  '0.82',
];

const publishedIpca = curve(
  EEconomicIndex.IPCA,
  PUBLISHED_IPCA.map((percent, month) => {
    const start = CalendarDate.of('2024-01-01').addMonths(month);
    return [
      start.toIsoString(),
      start.addMonths(1).addDays(-1).toIsoString(),
      new Decimal(percent).div(100).toFixed(),
    ];
  }),
);

describe('InvestmentCalculator domain service', () => {
  it('returns the gross balance evolution and a separate maturity tax summary', () => {
    const input = scenario();
    const result = calculator.calculate(input).value;
    const { months } = result.balanceEvolution;
    expect(
      months.map(({ month, businessDays }) => [
        month.toIsoString(),
        businessDays,
      ]),
    ).toEqual([['2026-01', 2]]);
    const expected = 1000 * Math.pow(1.12, 2 / 252);
    expect(result.gross.finalBalance.amount.toNumber()).toBeCloseTo(
      expected,
      10,
    );
    expect(result.principal.equals(input.principal)).toBe(true);
    expect(
      result.gross.finalBalance.equals(months[0].closingGrossBalance),
    ).toBe(true);
    // Four calendar days, despite only two accrual periods.
    expect(
      result.taxes.iof.amount.amount.equals(
        result.gross.earnings.amount.times('0.86'),
      ),
    ).toBe(true);
    expect(
      result.taxes.incomeTax.amount.amount.equals(
        result.gross.earnings.amount
          .minus(result.taxes.iof.amount.amount)
          .times('0.225'),
      ),
    ).toBe(true);
    expect(
      result.net.finalBalance.equals(
        result.gross.finalBalance.subtract(result.taxes.total),
      ),
    ).toBe(true);
    expect(result.gross.finalBalance.amount.decimalPlaces()).toBeGreaterThan(2);
  });

  it('compounds a fixed annual rate over 252 business days', () => {
    const start = CalendarDate.of('2026-01-02');
    let maturity = start;
    let count = 0;
    while (count < 252) {
      maturity = maturity.addDays(1);
      if (BusinessDayCalendar.isBusinessDay(maturity)) count++;
    }
    const result = calculator.calculate(
      scenario({ end: maturity.toIsoString() }),
    ).value;
    expect(result.term.businessDays).toBe(252);
    expect(
      result.gross.finalBalance.amount
        .minus(1120)
        .abs()
        .lessThan('0.000000000001'),
    ).toBe(true);
  });

  it.each([
    [ETitleType.CDB, '0.099'],
    [ETitleType.LCI, '0.12'],
    [ETitleType.LCA, '0.12'],
  ])(
    'projects the %s term and its gross and net rates of return',
    (titleType, netAnnual) => {
      const result = calculator.calculate(
        scenario({ titleType, end: '2027-01-07' }),
      ).value;
      expect(result.term.businessDays).toBe(252);
      // A year of 370 calendar days, in the 17.5% income-tax bracket.
      expect(result.term.calendarDays).toBe(370);
      const gross = result.gross.rateOfReturn;
      const net = result.net.rateOfReturn;
      expect(gross.annual.toFixed(12)).toBe('0.120000000000');
      expect(gross.forPeriod.toFixed(12)).toBe('0.120000000000');
      expect(net.annual.toFixed(12)).toBe(new Decimal(netAnnual).toFixed(12));
      expect(
        result.net.finalBalance.equals(
          result.gross.finalBalance.subtract(result.taxes.total),
        ),
      ).toBe(true);
    },
  );

  it('skips Good Friday and the weekend without adding accrual periods', () => {
    const cdi = curve(EEconomicIndex.CDI, [
      ['2026-04-02', '2026-04-02', '0.12'],
    ]);
    const result = calculator.calculate(
      scenario({
        remuneration: percentageOf(EEconomicIndex.CDI, '1'),
        start: '2026-04-02',
        end: '2026-04-06',
        curve: cdi,
      }),
    ).value;
    expect(result.term.businessDays).toBe(1);
    expect(result.gross.finalBalance.amount.toNumber()).toBeCloseTo(
      1000 * Math.pow(1.12, 1 / 252),
      10,
    );
    // Taxes count four calendar days across the holiday and weekend.
    expect(
      result.taxes.iof.amount.amount.equals(
        result.gross.earnings.amount.times('0.86'),
      ),
    ).toBe(true);
  });

  describe.each([EEconomicIndex.CDI, EEconomicIndex.SELIC])(
    'a percentage of the %s',
    (index) => {
      it.each(['0.5', '1', '1.05', '2'])(
        'applies %s of the daily index rate',
        (rate) => {
          const result = calculator.calculate(
            scenario({
              remuneration: percentageOf(index, rate),
              curve: curve(index),
            }),
          ).value;
          const expectedFactor =
            1 + (Math.pow(1.12, 1 / 252) - 1) * Number(rate);
          expect(result.gross.finalBalance.amount.toNumber()).toBeCloseTo(
            1000 * expectedFactor * expectedFactor,
            10,
          );
        },
      );

      it('uses start-date rates, excludes maturity, and needs no weekend values', () => {
        const inputUntil = (end: string) =>
          scenario({
            remuneration: percentageOf(index, '1.05'),
            end,
            curve: curve(index, [
              ['2026-01-02', '2026-01-02', '0.12'],
              ['2026-01-05', '2026-01-05', '0.20'],
            ]),
          });
        const finalBalanceOn = (end: string) =>
          calculator
            .calculate(inputUntil(end))
            .value.gross.finalBalance.amount.toNumber();
        const fridayFactor = 1 + (Math.pow(1.12, 1 / 252) - 1) * 1.05;
        const mondayFactor = 1 + (Math.pow(1.2, 1 / 252) - 1) * 1.05;
        expect(finalBalanceOn('2026-01-05')).toBeCloseTo(
          1000 * fridayFactor,
          10,
        );
        expect(finalBalanceOn('2026-01-06')).toBeCloseTo(
          1000 * fridayFactor * mondayFactor,
          10,
        );
        const input = inputUntil('2026-01-06');
        expect(calculator.calculate(input).value).toEqual(
          calculator.calculate(input).value,
        );
      });

      it('allows an explicit zero index rate', () => {
        const result = calculator.calculate(
          scenario({
            remuneration: percentageOf(index),
            curve: curve(index, [['2026-01-02', '2026-01-05', '0']]),
          }),
        ).value;
        expect(result.gross.finalBalance.amount.toString()).toBe('1000');
        expect(result.taxes.total.isZero).toBe(true);
        expect(
          result.balanceEvolution.months.every(
            (month) => month.monthGrossEarnings.isZero,
          ),
        ).toBe(true);
      });

      it('reports every missing required reference without a partial result', () => {
        const result = calculator.calculate(
          scenario({
            remuneration: percentageOf(index),
            curve: curve(index, [['2026-01-06', '2026-01-06', '0.12']]),
          }),
        );
        expect(result.isErr()).toBe(true);
        expect(result.error).toBeInstanceOf(InvestmentCalculationError);
        expect(result.error.code).toBe(
          EAppErrorCode.INVESTMENT_CURVE_COVERAGE_MISSING,
        );
        // 2026-01-02 and 2026-01-05 are consecutive business-day references.
        expect(result.error.metadata?.['missingRanges']).toEqual([
          { start: '2026-01-02', end: '2026-01-05' },
        ]);
      });

      it("uses the last interval's value after its end", () => {
        const held = calculator.calculate(
          scenario({
            remuneration: percentageOf(index),
            curve: curve(index, [['2026-01-02', '2026-01-02', '0.12']]),
          }),
        ).value;
        const covered = calculator.calculate(
          scenario({ remuneration: percentageOf(index), curve: curve(index) }),
        ).value;
        expect(held.gross.finalBalance.equals(covered.gross.finalBalance)).toBe(
          true,
        );
      });
    },
  );

  // Computed outside the application. The index alone grows 1.1087594, against
  // 1.10875983 in the Banco Central's calculator, which rounds each day.
  it('compounds a rate over the published SELIC of 2024', () => {
    const { gross, net, taxes } = calculator.calculate(
      scenario({
        remuneration: indexPlus(EEconomicIndex.SELIC, '0.015'),
        principal: '10000',
        start: '2024-01-02',
        end: '2025-01-02',
        curve: curve(EEconomicIndex.SELIC, [
          ['2024-01-02', '2024-01-31', '0.1165'],
          ['2024-02-01', '2024-03-20', '0.1115'],
          ['2024-03-21', '2024-05-08', '0.1065'],
          ['2024-05-09', '2024-09-18', '0.1040'],
          ['2024-09-19', '2024-11-06', '0.1065'],
          ['2024-11-07', '2024-12-11', '0.1115'],
          ['2024-12-12', '2024-12-31', '0.1215'],
        ]),
      }),
    ).value;

    expect(gross.finalBalance.amount.toFixed(2)).toBe('11254.57');
    expect(taxes.incomeTax.amount.amount.toFixed(2)).toBe('219.55');
    expect(net.finalBalance.amount.toFixed(2)).toBe('11035.02');
  });

  // Computed outside the application from the published index, under B3's
  // default contract.
  it.each([
    // Starts within a period, which it counts in part.
    ['2024-03-20', '2026-08-17', '0.07', '13136.72', '470.51', '12666.22'],
    // Anniversaries before the 15th use the index of two months before.
    ['2024-03-20', '2026-06-10', '0.065', '12803.70', '420.55', '12383.14'],
    // Two of its months had deflation.
    ['2025-08-18', '2026-09-18', '0.05', '10978.09', '171.17', '10806.92'],
  ])(
    'compounds a rate over the published IPCA from %s to %s',
    (start, end, rate, gross, incomeTax, net) => {
      const result = calculator.calculate(
        scenario({
          remuneration: indexPlus(EEconomicIndex.IPCA, rate),
          principal: '10000',
          start,
          end,
          curve: publishedIpca,
        }),
      ).value;

      expect(result.gross.finalBalance.amount.toFixed(2)).toBe(gross);
      expect(result.taxes.incomeTax.amount.amount.toFixed(2)).toBe(incomeTax);
      expect(result.net.finalBalance.amount.toFixed(2)).toBe(net);
    },
  );

  it('earns exactly one whole month between two anniversaries', () => {
    const finalBalanceFrom = (start: string) =>
      calculator.calculate(
        scenario({
          // Too small to show, since a contracted rate cannot be zero.
          remuneration: indexPlus(EEconomicIndex.IPCA, '0.000000000000001'),
          start,
          end: '2025-10-15',
          curve: publishedIpca,
        }),
      ).value.gross.finalBalance.amount;
    // Two purchases with the same maturity differ by what the first one earned
    // before the second.
    const growthBetween = (start: string, laterStart: string) =>
      finalBalanceFrom(start)
        .div(finalBalanceFrom(laterStart))
        .toDecimalPlaces(10)
        .toFixed();

    // July, then the deflation of August.
    expect(growthBetween('2024-07-15', '2024-08-15')).toBe('1.0038');
    // The 15th of September is a Sunday.
    expect(growthBetween('2024-08-15', '2024-09-16')).toBe('0.9998');
    expect(growthBetween('2024-09-16', '2024-10-15')).toBe('1.0044');
  });

  it('rejects non-business investment or maturity dates', () => {
    expect(
      calculator.calculate(scenario({ start: '2026-01-03' })).error.code,
    ).toBe(EAppErrorCode.INVESTMENT_DATE_NOT_BUSINESS_DAY);
  });

  describe('check', () => {
    it('accepts a supported scenario on business days without reading rates', () => {
      expect(
        calculator
          .check(
            scenario({
              remuneration: percentageOf(EEconomicIndex.CDI),
              end: '2026-03-06',
              curve: curve(EEconomicIndex.CDI),
            }),
          )
          .isOk(),
      ).toBe(true);
    });

    it('rejects non-business dates', () => {
      expect(calculator.check(scenario({ start: '2026-01-03' })).error).toEqual(
        expect.objectContaining({
          code: EAppErrorCode.INVESTMENT_DATE_NOT_BUSINESS_DAY,
          metadata: { field: 'investmentDate', date: '2026-01-03' },
        }),
      );
      expect(
        calculator.check(scenario({ end: '2026-01-10' })).error.metadata,
      ).toEqual({ field: 'maturityDate', date: '2026-01-10' });
    });
  });

  it.each([ETitleType.LCI, ETitleType.LCA])(
    'accrues %s like a CDB, without income tax',
    (titleType) => {
      const dates = { start: '2026-01-02', end: '2026-10-02' };
      const cdb = calculator.calculate(scenario(dates)).value;
      const result = calculator.calculate(
        scenario({ ...dates, titleType }),
      ).value;
      expect(result.gross.finalBalance.equals(cdb.gross.finalBalance)).toBe(
        true,
      );
      expect(result.taxes.incomeTax.rate).toBeNull();
      expect(result.taxes.total.isZero).toBe(true);
      expect(result.net.finalBalance.equals(result.gross.finalBalance)).toBe(
        true,
      );
      expect(cdb.taxes.total.isPositive).toBe(true);
    },
  );

  it.each([ETitleType.LCI, ETitleType.LCA])(
    'discounts the flat income tax from a %s invested in 2027',
    (titleType) => {
      const dates = { start: '2027-01-04', end: '2027-10-04' };
      const result = calculator.calculate(
        scenario({ ...dates, titleType }),
      ).value;
      expect(result.taxes.incomeTax.rate?.value.toString()).toBe('0.05');
      expect(result.taxes.incomeTax.amount.amount.toString()).toBe(
        result.gross.earnings.amount.times('0.05').toString(),
      );
    },
  );

  // 11% exempt beats 12.5% taxed at 15%; 11% taxed at 5% does not.
  it.each([
    ['2026-12-31', '2029-06-29', ETitleType.LCI],
    ['2027-01-04', '2029-07-03', ETitleType.CDB],
  ])(
    'ranks an LCI against a CDB invested on %s by what is left after tax',
    (start, end, leader) => {
      const compared = [
        { titleType: ETitleType.CDB, remuneration: fixedRate('0.125') },
        { titleType: ETitleType.LCI, remuneration: fixedRate('0.11') },
      ].map(({ titleType, remuneration }) => {
        const result = calculator.calculate(
          scenario({ start, end, titleType, remuneration }),
        ).value;
        return comparedSimulation(
          titleType,
          comparedResult({
            netAnnualReturn: result.net.rateOfReturn.annual,
          }),
        );
      });
      const comparison = SimulationComparison.of(compared);
      expect(comparison.standingOf(leader)?.isLeader).toBe(true);
    },
  );

  it('preserves fractional principal precision', () => {
    const result = calculator.calculate(
      scenario({
        remuneration: percentageOf(EEconomicIndex.SELIC, '1'),
        principal: '1000.123456789123456',
        curve: curve(EEconomicIndex.SELIC, [['2026-01-02', '2026-01-05', '0']]),
      }),
    ).value;
    expect(result.net.finalBalance.amount.toString()).toBe(
      '1000.123456789123456',
    );
  });

  it('returns a typed failure for numerical overflow', () => {
    const result = calculator.calculate(
      scenario({
        remuneration: fixedRate('1e1000'),
        principal: '1e9000000000000000',
      }),
    );
    expect(result.isErr()).toBe(true);
    expect(result.error.code).toBe(EAppErrorCode.INVESTMENT_CALCULATION_FAILED);
    expect(result.error.kind).toBe('unexpected');
  });

  describe('accrual periods', () => {
    const businessDaysByMonth = (start: string, end: string) =>
      calculator
        .calculate(scenario({ start, end }))
        .value.balanceEvolution.months.map(({ month, businessDays }) => [
          month.toIsoString(),
          businessDays,
        ]);

    it('chains business days across Carnival holidays', () => {
      expect(businessDaysByMonth('2026-02-13', '2026-02-19')).toEqual([
        ['2026-02', 2],
      ]);
    });

    it('crosses the year boundary without accruing on New Year', () => {
      expect(businessDaysByMonth('2025-12-31', '2026-01-02')).toEqual([
        ['2026-01', 1],
      ]);
    });

    it.each([
      ['2026-01-03', '2026-01-06', 'investmentDate'],
      ['2026-01-02', '2026-01-04', 'maturityDate'],
      ['2026-04-03', '2026-04-06', 'investmentDate'],
      ['2026-04-02', '2026-04-03', 'maturityDate'],
    ])('rejects non-business dates %s to %s', (start, end, field) => {
      const error = calculator.calculate(scenario({ start, end })).error;
      expect(error.code).toBe(EAppErrorCode.INVESTMENT_DATE_NOT_BUSINESS_DAY);
      expect(error.metadata?.['field']).toBe(field);
    });
  });
});
