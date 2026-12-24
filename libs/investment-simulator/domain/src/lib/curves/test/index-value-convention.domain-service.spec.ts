import {
  CalendarDate,
  CalendarDateRange,
  Money,
  UtcInstant,
} from '@investflow/shared-domain';
import { InvestmentCalculator } from '../../calculations/investment-calculator.domain-service';
import { InvestmentScenario } from '../../calculations/investment-scenario.vo';
import { IndexValuePathBuilder } from '../../index-value-paths/index-value-path-builder.domain-service';
import type { RemunerationTerms } from '../../offers/terms/remuneration/remuneration-terms.vo';
import {
  indexPlus,
  percentageOf,
} from '../../offers/terms/remuneration/test/remuneration-fixture';
import { ETitleType } from '../../offers/title-type.enum';
import { CurveInterval } from '../curve-interval.vo';
import { Curve } from '../curve.aggregate';
import {
  CurveForecastSurveyApplied,
  CurvePublishedValuesApplied,
  CurveValuesChanged,
} from '../curve.events';
import { EEconomicIndex } from '../economic-index.enum';
import { IndexValue } from '../index-value.vo';
import {
  targetSelicMedians,
  TargetSelicSurveyDate,
} from './target-selic-survey-fixture';

const AT = UtcInstant.ofIso('2026-12-24T12:00:00Z');
const day = (iso: string) => CalendarDate.of(iso);

function interval(start: string, end: string, value: string) {
  return CurveInterval.create(
    CalendarDateRange.of(day(start), day(end)),
    IndexValue.of(value),
  );
}

// A system curve whose last published value is of the date given.
function publishedUntil(
  date: string,
  value: string,
  index = EEconomicIndex.CDI,
) {
  return Curve.reconstitute({
    id: 'curve-1',
    index,
    ownerId: null,
    name: index,
    description: null,
    revision: 1,
    valuesRevision: 1,
    forecast: null,
    deletedAt: null,
    intervals: [interval('2026-01-02', date, value)],
  });
}

function surveyed(curve: Curve, surveyDate: TargetSelicSurveyDate) {
  const applied = curve.applyForecastSurvey(
    day(surveyDate),
    targetSelicMedians(surveyDate),
    AT,
  );
  if (applied.isErr()) throw applied.error;
  return curve.markPersisted();
}

function publish(curve: Curve, date: string, value: string) {
  const applied = curve.applyPublishedValues(
    [{ referenceDate: day(date), value: IndexValue.of(value) }],
    AT,
  );
  if (applied.isErr()) throw applied.error;
}

// Each rate with the first date it is in force, in points.
const ratesOf = (curve: Curve) =>
  (curve.forecast?.intervals ?? []).map(({ range, value }) => [
    range.start.toIsoString(),
    value.value.times(100).toNumber(),
  ]);

const valueOn = (curve: Curve, date: string) =>
  IndexValuePathBuilder.followingMarket(curve)
    .valueOver(CalendarDateRange.of(day(date), day(date)))
    .value.value.times(100)
    .toNumber();

describe('AnnualRateConvention, over a survey of the target SELIC', () => {
  it.each([EEconomicIndex.CDI, EEconomicIndex.SELIC])(
    'keeps the %s 0.10 points below it, in 8 equal steps a year after the last meeting',
    (index) => {
      const curve = surveyed(
        publishedUntil('2026-12-23', '0.1365', index),
        '2026-12-18',
      );

      expect(ratesOf(curve)).toEqual([
        ['2026-12-24', 13.65],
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
      expect(curve.forecast?.lastInterval.range.end.toIsoString()).toBe(
        '2031-12-31',
      );
      expect(valueOn(curve, '2045-06-12')).toBe(9.9);
    },
  );

  it('takes one step for each meeting left in the year the survey stops in', () => {
    const curve = surveyed(
      publishedUntil('2026-07-14', '0.1415'),
      '2026-07-10',
    );

    expect(ratesOf(curve)).toEqual([
      ['2026-07-15', 14.15],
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
    expect(curve.forecast?.lastInterval.range.end.toIsoString()).toBe(
      '2030-12-31',
    );
  });

  it('reads the medians in any order', () => {
    const curve = publishedUntil('2026-12-23', '0.1365');
    curve.applyForecastSurvey(
      day('2026-12-18'),
      [...targetSelicMedians('2026-12-18')].reverse(),
      AT,
    );

    expect(ratesOf(curve)).toEqual(
      ratesOf(surveyed(publishedUntil('2026-12-23', '0.1365'), '2026-12-18')),
    );
  });

  it.each([
    ['0.02', 1.9],
    ['0.0005', 0],
  ])('never goes below zero, with a target of %s', (target, expected) => {
    const curve = publishedUntil('2026-12-23', '0.1365');
    curve.applyForecastSurvey(
      day('2026-12-18'),
      [
        {
          period: CalendarDateRange.of(day('2027-01-28'), day('2027-03-17')),
          value: IndexValue.of(target),
        },
      ],
      AT,
    );

    expect(valueOn(curve, '2027-01-28')).toBe(expected);
  });
});

describe('AnnualRateConvention, over a value published after a survey', () => {
  it('leaves results current on a day that keeps the rate', () => {
    const curve = surveyed(
      publishedUntil('2026-12-23', '0.1365'),
      '2026-12-18',
    );
    const [, ...changes] = ratesOf(curve);

    publish(curve, '2026-12-24', '0.1365');

    expect(ratesOf(curve)).toEqual([['2026-12-25', 13.65], ...changes]);
    expect(curve.getDomainEvents()).toEqual([
      expect.any(CurvePublishedValuesApplied),
    ]);
  });

  it('leaves results current when Copom decides as surveyed', () => {
    const curve = surveyed(
      publishedUntil('2026-08-05', '0.1415'),
      '2026-07-31',
    );

    publish(curve, '2026-08-06', '0.139');

    expect(curve.lastInterval.range.start.toIsoString()).toBe('2026-08-06');
    expect(curve.getDomainEvents()).toEqual([
      expect.any(CurvePublishedValuesApplied),
    ]);
  });

  it('holds a surprise until the next change surveyed, and recalculates once', () => {
    const curve = surveyed(
      publishedUntil('2026-11-04', '0.1365'),
      '2026-10-30',
    );
    expect(valueOn(curve, '2026-11-05')).toBe(13.4);

    publish(curve, '2026-11-05', '0.1365');

    expect(ratesOf(curve).slice(0, 2)).toEqual([
      ['2026-11-06', 13.65],
      ['2027-06-17', 13.15],
    ]);
    expect(curve.getDomainEvents()).toEqual([
      expect.any(CurveValuesChanged),
      expect.any(CurvePublishedValuesApplied),
    ]);
    curve.markPersisted();

    publish(curve, '2026-11-06', '0.1365');

    expect(valueOn(curve, '2027-06-16')).toBe(13.65);
    expect(curve.getDomainEvents()).toEqual([
      expect.any(CurvePublishedValuesApplied),
    ]);
  });

  it('holds a change between meetings over the meetings expected to change nothing', () => {
    const curve = surveyed(
      publishedUntil('2026-12-23', '0.1365'),
      '2026-12-18',
    );

    publish(curve, '2027-01-05', '0.1315');

    expect(valueOn(curve, '2027-08-04')).toBe(13.15);
    expect(valueOn(curve, '2027-08-05')).toBe(13.4);
  });

  it('keeps the forecast to its end when no change is left in it', () => {
    const curve = surveyed(
      publishedUntil('2026-12-23', '0.1365'),
      '2026-12-18',
    );

    publish(curve, '2030-12-05', '0.095');

    expect(ratesOf(curve)).toEqual([['2030-12-06', 9.5]]);
    expect(curve.forecast?.lastInterval.range.end.toIsoString()).toBe(
      '2031-12-31',
    );

    publish(curve, '2032-01-02', '0.095');

    expect(curve.forecast).toBeNull();
  });

  it('restores a stored forecast unchanged', () => {
    const curve = surveyed(
      publishedUntil('2026-12-23', '0.1365'),
      '2026-12-18',
    );

    const restored = Curve.reconstitute({
      id: curve.id,
      index: curve.index,
      ownerId: null,
      name: curve.name,
      description: null,
      intervals: curve.intervals,
      revision: curve.revision,
      valuesRevision: curve.valuesRevision,
      forecast: curve.forecast,
      deletedAt: null,
    });

    expect(ratesOf(restored)).toEqual(ratesOf(curve));
  });

  it('recalculates nothing for the medians already in force', () => {
    const curve = surveyed(
      publishedUntil('2026-12-23', '0.1365'),
      '2026-12-18',
    );

    curve.applyForecastSurvey(
      day('2026-12-24'),
      targetSelicMedians('2026-12-18'),
      AT,
    );

    expect(curve.forecast?.surveyDate.toIsoString()).toBe('2026-12-24');
    expect(curve.valuesRevision).toBe(2);
    expect(curve.getDomainEvents()).toEqual([
      expect.any(CurveForecastSurveyApplied),
    ]);
  });
});

describe('InvestmentCalculator, over the forecast of the target SELIC', () => {
  function balances(
    curve: Curve,
    titleType: ETitleType,
    remuneration: RemunerationTerms,
    [start, end]: readonly [string, string],
  ) {
    const scenario = InvestmentScenario.create({
      principal: Money.of('10000'),
      investmentDate: day(start),
      maturityDate: day(end),
      titleType,
      remuneration,
      indexValues: IndexValuePathBuilder.followingMarket(curve),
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
      const curve = publishedUntil('2026-12-23', '0.1365', index);
      const term = ['2026-12-28', maturity] as const;

      expect(balances(curve, titleType, remuneration, term)).toEqual(held);
      surveyed(curve, '2026-12-18');
      expect(balances(curve, titleType, remuneration, term)).toEqual(forecast);
    },
  );

  it('follows the steps of the year the survey stops in', () => {
    const curve = publishedUntil('2026-07-14', '0.1415');
    const cdb = () =>
      balances(curve, ETitleType.CDB, percentageOf(CDI, '1'), [
        '2026-07-15',
        '2028-12-28',
      ]);

    expect(cdb()).toEqual(['13805.13', '13234.36']);
    surveyed(curve, '2026-07-10');
    expect(cdb()).toEqual(['13312.52', '12815.64']);
  });
});
