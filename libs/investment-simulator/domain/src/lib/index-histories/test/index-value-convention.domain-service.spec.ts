import {
  CalendarDate,
  CalendarDateRange,
  Money,
} from '@investflow/shared-domain';
import { InvestmentCalculator } from '../../calculations/investment-calculator.domain-service';
import { InvestmentScenario } from '../../calculations/investment-scenario.vo';
import type { IndexForecast } from '../../index-forecasts/index-forecast.aggregate';
import {
  focusForecast,
  unsurveyedMarketForecast,
} from '../../index-forecasts/test/market-forecast-fixture';
import {
  IndexValuesUsedBuilder,
  type PublishedIndexIntervals,
} from '../../index-values-used/index-values-used-builder.domain-service';
import type { RemunerationTerms } from '../../offers/terms/remuneration/remuneration-terms.vo';
import {
  indexPlus,
  percentageOf,
} from '../../offers/terms/remuneration/test/remuneration-fixture';
import { ETitleType } from '../../offers/title-type.enum';
import { IndexValueInterval } from '../index-value-interval.vo';
import { EEconomicIndex } from '../economic-index.enum';
import {
  INDEX_VALUE_CONVENTIONS,
  type SurveyedForecast,
} from '../index-value-convention.domain-service';
import { IndexValue } from '../index-value.vo';
import {
  targetSelicMedians,
  TargetSelicSurveyDate,
} from './target-selic-survey-fixture';

const day = (iso: string) => CalendarDate.of(iso);

// The published values of an index, up to the date given.
const publishedUntil = (
  date: string,
  value: string,
  index = EEconomicIndex.CDI,
) => ({
  index,
  intervals: [
    IndexValueInterval.create(
      CalendarDateRange.of(day('2026-01-02'), day(date)),
      IndexValue.of(value),
    ),
  ],
});

// Each rate with the first date it is in force, in points.
const ratesOf = (forecast: SurveyedForecast | null) =>
  forecast?.steps.map(({ startDate, value }) => [
    startDate.toIsoString(),
    value.value.times(100).toNumber(),
  ]);

const forecastOf = (index: EEconomicIndex, surveyDate: TargetSelicSurveyDate) =>
  INDEX_VALUE_CONVENTIONS[index].forecastFrom(targetSelicMedians(surveyDate));

describe('AnnualRateConvention, over a survey of the target SELIC', () => {
  it.each([EEconomicIndex.CDI, EEconomicIndex.SELIC])(
    'keeps the %s 0.10 points below it, in 8 equal steps a year after the last meeting',
    (index) => {
      const forecast = forecastOf(index, '2026-12-18');

      expect(ratesOf(forecast)).toEqual([
        ['2027-01-28', 13.65],
        ['2027-08-05', 13.4],
        ['2027-09-23', 13.15],
        ['2027-10-28', 12.9],
        ['2027-12-09', 12.65],
        ['2028-03-16', 12.4],
        ['2028-04-27', 12.15],
        ['2028-06-16', 11.9],
        ['2028-08-03', 11.65],
        ['2028-09-21', 11.4625],
        ['2028-10-26', 11.4],
        ['2028-12-07', 10.9],
        ['2029-01-22', 10.8375],
        ['2029-03-08', 10.775],
        ['2029-04-23', 10.7125],
        ['2029-06-07', 10.65],
        ['2029-07-23', 10.5875],
        ['2029-09-06', 10.525],
        ['2029-10-22', 10.4625],
        ['2029-12-06', 10.4],
        ['2030-01-21', 10.3375],
        ['2030-03-07', 10.275],
        ['2030-04-22', 10.2125],
        ['2030-06-06', 10.15],
        ['2030-07-22', 10.0875],
        ['2030-09-05', 10.025],
        ['2030-10-21', 9.9625],
        ['2030-12-05', 9.9],
      ]);
      expect(forecast?.endDate.toIsoString()).toBe('2031-12-31');
    },
  );

  it('takes one step for each meeting left in the year the survey stops in', () => {
    const forecast = forecastOf(EEconomicIndex.CDI, '2026-07-10');

    expect(ratesOf(forecast)).toEqual([
      ['2026-08-06', 13.9],
      ['2027-01-28', 13.65],
      ['2027-03-18', 13.4],
      ['2027-04-29', 13.15],
      ['2027-06-17', 12.9],
      ['2027-08-05', 12.65],
      ['2027-09-23', 12.4],
      ['2027-10-28', 12.15],
      ['2027-12-09', 11.9],
      ['2028-03-16', 11.65],
      ['2028-04-27', 11.4],
      ['2028-07-31', 11.15],
      ['2028-09-11', 10.9],
      ['2028-10-25', 10.65],
      ['2028-12-07', 10.4],
      ['2029-01-22', 10.3375],
      ['2029-03-08', 10.275],
      ['2029-04-23', 10.2125],
      ['2029-06-07', 10.15],
      ['2029-07-23', 10.0875],
      ['2029-09-06', 10.025],
      ['2029-10-22', 9.9625],
      ['2029-12-06', 9.9],
    ]);
    expect(forecast?.endDate.toIsoString()).toBe('2030-12-31');
  });

  it('reads the medians in any order', () => {
    const reversed = [...targetSelicMedians('2026-12-18')].reverse();

    expect(
      ratesOf(
        INDEX_VALUE_CONVENTIONS[EEconomicIndex.CDI].forecastFrom(reversed),
      ),
    ).toEqual(ratesOf(forecastOf(EEconomicIndex.CDI, '2026-12-18')));
  });

  it.each([
    ['0.02', 1.9],
    ['0.0005', 0],
  ])('never goes below zero, with a target of %s', (target, expected) => {
    const forecast = INDEX_VALUE_CONVENTIONS[EEconomicIndex.CDI].forecastFrom([
      {
        period: CalendarDateRange.of(day('2027-01-28'), day('2027-03-17')),
        value: IndexValue.of(target),
      },
    ]);

    expect(ratesOf(forecast)).toEqual([['2027-01-28', expected]]);
  });
});

describe('MonthlyVariationConvention, over a survey of the IPCA', () => {
  it('follows the surveyed months, then spreads each year over its other months', () => {
    const median = (start: string, end: string, value: string) => ({
      period: CalendarDateRange.of(day(start), day(end)),
      value: IndexValue.of(value),
    });

    const forecast = INDEX_VALUE_CONVENTIONS[EEconomicIndex.IPCA].forecastFrom([
      median('2026-01-01', '2026-12-31', '0.052028'),
      median('2027-01-01', '2027-12-31', '0.053765'),
      median('2028-01-01', '2028-12-31', '0.04'),
      median('2026-12-01', '2026-12-31', '0.0041'),
      median('2027-01-01', '2027-01-31', '0.005'),
    ]);

    // 1.053765 ^ (1/12) - 1 = 0.00437366, to four places of a percentage.
    expect(
      forecast?.steps.map(({ startDate, value }) => [
        startDate.toIsoString(),
        value.value.toFixed(),
      ]),
    ).toEqual([
      ['2026-12-01', '0.0041'],
      ['2027-01-01', '0.005'],
      ['2027-02-01', '0.004374'],
      ['2028-01-01', '0.003274'],
    ]);
    expect(forecast?.endDate.toIsoString()).toBe('2028-12-31');
  });
});

describe('InvestmentCalculator, over the forecast of the target SELIC', () => {
  function balances({
    history,
    forecast,
    titleType,
    remuneration,
    term: [start, end],
  }: {
    readonly history: PublishedIndexIntervals;
    readonly forecast: IndexForecast;
    readonly titleType: ETitleType;
    readonly remuneration: RemunerationTerms;
    readonly term: readonly [string, string];
  }) {
    const scenario = InvestmentScenario.create({
      principal: Money.of('10000'),
      investmentDate: day(start),
      maturityDate: day(end),
      titleType,
      remuneration,
      indexValues: IndexValuesUsedBuilder.build(history, forecast),
    }).value;
    const { gross, net } = new InvestmentCalculator().calculate(scenario).value;
    return [gross, net].map(({ finalBalance }) =>
      finalBalance.amount.toFixed(2),
    );
  }

  const CDI = EEconomicIndex.CDI;
  const SELIC = EEconomicIndex.SELIC;

  it.each([
    [
      'CDB 100% of the CDI to 2031',
      ETitleType.CDB,
      percentageOf(CDI, '1'),
      '2031-12-29',
      ['18893.12', '17559.15'],
      ['16961.74', '15917.48'],
    ],
    [
      'CDB 110% of the CDI to 2028',
      ETitleType.CDB,
      percentageOf(CDI, '1.1'),
      '2028-12-28',
      ['13228.85', '12744.52'],
      ['12988.03', '12539.82'],
    ],
    [
      'CDB CDI + 1% to 2029',
      ETitleType.CDB,
      indexPlus(CDI, '0.01'),
      '2029-12-28',
      ['15074.62', '14313.43'],
      ['14438.41', '13772.65'],
    ],
    [
      'LCI 95% of the CDI to 2027',
      ETitleType.LCI,
      percentageOf(CDI, '0.95'),
      '2027-12-28',
      ['11287.09', '11287.09'],
      ['11266.65', '11266.65'],
    ],
    [
      'Tesouro Selic + 0.10% to 2031',
      ETitleType.TREASURY_BOND,
      indexPlus(SELIC, '0.001'),
      '2031-03-01',
      ['17061.40', '15975.50'],
      ['15749.50', '14863.60'],
    ],
    [
      'CDB 100% of the CDI to the first cut',
      ETitleType.CDB,
      percentageOf(CDI, '1'),
      '2027-08-05',
      ['10802.35', '10641.88'],
      ['10802.35', '10641.88'],
    ],
  ])(
    '%s: from the last rate held to the forecast',
    (_, titleType, remuneration, maturity, held, forecast) => {
      const index = titleType === ETitleType.TREASURY_BOND ? SELIC : CDI;
      const history = publishedUntil('2026-12-23', '0.1365', index);
      const term = ['2026-12-28', maturity] as const;

      const balancesOn = (market: IndexForecast) =>
        balances({ history, forecast: market, titleType, remuneration, term });

      expect(balancesOn(unsurveyedMarketForecast(index))).toEqual(held);
      expect(balancesOn(focusForecast(index, '2026-12-18'))).toEqual(forecast);
    },
  );

  it('follows the steps of the year the survey stops in', () => {
    const history = publishedUntil('2026-07-14', '0.1415');
    const cdb = (market: IndexForecast) =>
      balances({
        history,
        forecast: market,
        titleType: ETitleType.CDB,
        remuneration: percentageOf(CDI, '1'),
        term: ['2026-07-15', '2028-12-28'],
      });

    expect(cdb(unsurveyedMarketForecast(CDI))).toEqual([
      '13805.13',
      '13234.36',
    ]);
    expect(cdb(focusForecast(CDI, '2026-07-10'))).toEqual([
      '13312.52',
      '12815.64',
    ]);
  });
});

describe('IndexValueConvention.annualEquivalentOf', () => {
  it('compounds a monthly variation over a year and keeps an annual rate', () => {
    const annual = (index: EEconomicIndex, value: string) =>
      INDEX_VALUE_CONVENTIONS[index]
        .annualEquivalentOf(IndexValue.of(value))
        .toDecimalPlaces(6)
        .toFixed();

    expect(annual(EEconomicIndex.IPCA, '0.0036')).toBe('0.044066');
    expect(annual(EEconomicIndex.IPCA, '-0.0032')).toBe('-0.037731');
    expect(annual(EEconomicIndex.CDI, '0.1365')).toBe('0.1365');
  });
});
