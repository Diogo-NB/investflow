import { CalendarDate, CalendarDateRange } from '@investflow/shared-domain';
import { CurveInterval } from '../../curves/curve-interval.vo';
import { EEconomicIndex } from '../../curves/economic-index.enum';
import { IndexValue } from '../../curves/index-value.vo';
import { ForecastStep } from '../../index-forecasts/forecast-step.vo';
import {
  focusForecast,
  unsurveyedMarketForecast,
} from '../../index-forecasts/test/market-forecast-fixture';
import { IndexValuePathBuilder } from '../index-value-path-builder.domain-service';
import type { IndexValuePath } from '../index-value-path.vo';

const { CDI, SELIC, IPCA } = EEconomicIndex;

const interval = (start: string, end: string, value: string) =>
  CurveInterval.create(
    CalendarDateRange.of(CalendarDate.of(start), CalendarDate.of(end)),
    IndexValue.of(value),
  );

const follow = (
  index: EEconomicIndex,
  intervals: readonly CurveInterval[],
  steps: readonly (readonly [string, string])[],
) =>
  IndexValuePathBuilder.build(
    { index, intervals },
    {
      index,
      steps: steps.map(([start, value]) =>
        ForecastStep.of(CalendarDate.of(start), IndexValue.of(value)),
      ),
    },
  );

const valueOn = (path: IndexValuePath, date: string) =>
  path
    .valueOver(
      CalendarDateRange.of(CalendarDate.of(date), CalendarDate.of(date)),
    )
    .value.value.toFixed();

// Published through Wednesday, 23 December 2026.
const PUBLISHED = [
  interval('2024-01-02', '2025-06-18', '0.1465'),
  interval('2025-06-19', '2026-12-23', '0.1365'),
];

describe('IndexValuePathBuilder', () => {
  it('repeats the last published value until the first step, then follows the steps', () => {
    const path = follow(CDI, PUBLISHED, [
      ['2027-07-01', '0.12'],
      ['2028-07-01', '0.09'],
    ]);

    expect(path.repeated).toEqual(
      interval('2026-12-24', '2027-06-30', '0.1365'),
    );
    expect(valueOn(path, '2025-01-02')).toBe('0.1465');
    expect(valueOn(path, '2027-06-30')).toBe('0.1365');
    expect(valueOn(path, '2027-07-01')).toBe('0.12');
    expect(valueOn(path, '2028-07-01')).toBe('0.09');
    expect(valueOn(path, '2050-01-03')).toBe('0.09');
  });

  it('holds the published rate over a step that passed while another is to come', () => {
    const path = follow(CDI, PUBLISHED, [
      ['2026-12-01', '0.12'],
      ['2027-07-01', '0.09'],
    ]);

    expect(path.repeated).toEqual(
      interval('2026-12-24', '2027-06-30', '0.1365'),
    );
    expect(valueOn(path, '2026-12-24')).toBe('0.1365');
    expect(valueOn(path, '2027-07-01')).toBe('0.09');
  });

  it('follows the last step once every one passed, whatever rate was published', () => {
    const path = follow(CDI, PUBLISHED, [
      ['2025-01-02', '0.2'],
      ['2026-06-01', '0.11'],
    ]);

    expect(path.repeated).toBeNull();
    expect(valueOn(path, '2026-12-23')).toBe('0.1365');
    expect(valueOn(path, '2026-12-24')).toBe('0.11');
    expect(valueOn(path, '2040-01-02')).toBe('0.11');
  });

  it('starts a step on the day after the last published one without repeating it', () => {
    const path = follow(CDI, PUBLISHED, [['2026-12-24', '0.12']]);

    expect(path.repeated).toBeNull();
    expect(valueOn(path, '2026-12-24')).toBe('0.12');
  });

  it('counts a step on a weekend from the next business day', () => {
    // Saturday.
    const path = follow(SELIC, PUBLISHED, [['2026-12-26', '0.12']]);

    expect(valueOn(path, '2026-12-24')).toBe('0.1365');
    expect(valueOn(path, '2026-12-28')).toBe('0.12');
  });

  it('follows months for the IPCA, with the last one published until the first step', () => {
    const published = [
      interval('2026-10-01', '2026-10-31', '0.0058'),
      interval('2026-11-01', '2026-11-30', '0.0018'),
    ];

    const late = follow(IPCA, published, [['2027-03-01', '0.0045']]);
    expect(late.repeated).toEqual(
      interval('2026-12-01', '2027-02-28', '0.0018'),
    );
    expect(valueOn(late, '2027-02-01')).toBe('0.0018');
    expect(valueOn(late, '2027-03-01')).toBe('0.0045');

    const onTime = follow(IPCA, published, [['2026-12-01', '-0.001']]);
    expect(onTime.repeated).toBeNull();
    expect(valueOn(onTime, '2026-12-31')).toBe('-0.001');
    expect(valueOn(onTime, '2027-01-01')).toBe('-0.001');
  });

  it('follows the step in force after a month of the IPCA published with another value', () => {
    const path = follow(
      IPCA,
      [interval('2026-11-01', '2026-11-30', '0.0018')],
      [
        ['2026-10-01', '0.004'],
        ['2027-03-01', '0.0045'],
      ],
    );

    expect(path.repeated).toBeNull();
    expect(valueOn(path, '2026-11-01')).toBe('0.0018');
    expect(valueOn(path, '2026-12-01')).toBe('0.004');
    expect(valueOn(path, '2027-02-01')).toBe('0.004');
    expect(valueOn(path, '2027-03-01')).toBe('0.0045');
  });

  it('refuses the published values of another index', () => {
    expect(() =>
      IndexValuePathBuilder.build(
        { index: SELIC, intervals: PUBLISHED },
        {
          index: CDI,
          steps: [
            ForecastStep.of(CalendarDate.of('2027-01-04'), IndexValue.of('1')),
          ],
        },
      ),
    ).toThrow();
  });
});

describe('IndexValuePathBuilder, on the forecast of the market', () => {
  const PUBLISHED_CDI = { index: CDI, intervals: PUBLISHED };

  it('holds the last published value before the first survey', () => {
    const path = IndexValuePathBuilder.build(
      PUBLISHED_CDI,
      unsurveyedMarketForecast(CDI),
    );

    expect(valueOn(path, '2026-12-23')).toBe('0.1365');
    expect(valueOn(path, '2045-06-12')).toBe('0.1365');
  });

  it('holds the published rate until the next change surveyed', () => {
    const curve = {
      index: CDI,
      intervals: [interval('2026-09-17', '2026-11-05', '0.1365')],
    };

    const path = IndexValuePathBuilder.build(
      curve,
      focusForecast(CDI, '2026-10-30'),
    );

    // Copom kept the rate on 5 November, when the survey expected 13.40%.
    expect(valueOn(path, '2026-11-06')).toBe('0.1365');
    expect(valueOn(path, '2027-06-16')).toBe('0.1365');
    expect(valueOn(path, '2027-06-17')).toBe('0.1315');
    expect(valueOn(path, '2045-06-12')).toBe('0.099');
  });

  it('keeps a change surveyed for a later date when Copom moves the rate before', () => {
    const path = IndexValuePathBuilder.build(
      {
        index: CDI,
        intervals: [
          ...PUBLISHED,
          interval('2027-05-04', '2027-06-10', '0.129'),
        ],
      },
      focusForecast(CDI, '2026-12-18'),
    );

    expect(valueOn(path, '2027-06-11')).toBe('0.129');
    expect(valueOn(path, '2027-08-04')).toBe('0.129');
    expect(valueOn(path, '2027-08-05')).toBe('0.134');
  });

  it('holds the last value surveyed once no change is left', () => {
    const path = IndexValuePathBuilder.build(
      {
        index: CDI,
        intervals: [interval('2030-12-05', '2032-01-02', '0.095')],
      },
      focusForecast(CDI, '2026-12-18'),
    );

    expect(valueOn(path, '2032-01-02')).toBe('0.095');
    expect(valueOn(path, '2032-01-05')).toBe('0.099');
  });

  it('expects something until the survey ends, unless the published values passed it', () => {
    const surveyEnd = CalendarDate.of('2031-12-31');
    const through = (publishedEnd: string, end: CalendarDate | null) =>
      IndexValuePathBuilder.build(
        {
          index: CDI,
          intervals: [interval('2026-01-02', publishedEnd, '0.1365')],
        },
        focusForecast(CDI, '2026-12-18'),
      )
        .expectedThrough(end)
        ?.toIsoString() ?? null;

    expect(through('2026-12-23', surveyEnd)).toBe('2031-12-31');
    expect(through('2031-12-30', surveyEnd)).toBe('2031-12-31');
    expect(through('2031-12-31', surveyEnd)).toBeNull();
    // A user's forecast goes on.
    expect(through('2026-12-23', null)).toBeNull();
  });

  it('gives the values until the last date surveyed, for a copy', () => {
    const intervals = IndexValuePathBuilder.build(
      PUBLISHED_CDI,
      focusForecast(CDI, '2026-12-18'),
    ).intervalsUntil(CalendarDate.of('2031-12-31'));

    expect(intervals.slice(0, 2)).toEqual(PUBLISHED);
    expect(intervals.at(-1)).toEqual(
      interval('2030-12-05', '2031-12-31', '0.099'),
    );
  });
});
