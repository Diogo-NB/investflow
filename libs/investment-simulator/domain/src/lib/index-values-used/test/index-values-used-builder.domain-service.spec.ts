import { CalendarDate, CalendarDateRange } from '@investflow/shared-domain';
import { IndexValueInterval } from '../../index-histories/index-value-interval.vo';
import { EEconomicIndex } from '../../index-histories/economic-index.enum';
import { IndexValue } from '../../index-histories/index-value.vo';
import { ForecastStep } from '../../index-forecasts/forecast-step.vo';
import {
  focusForecast,
  unsurveyedMarketForecast,
} from '../../index-forecasts/test/market-forecast-fixture';
import { IndexValuesUsedBuilder } from '../index-values-used-builder.domain-service';
import type { IndexValuesUsed } from '../index-values-used.vo';

const { CDI, SELIC, IPCA } = EEconomicIndex;

const interval = (start: string, end: string, value: string) =>
  IndexValueInterval.create(
    CalendarDateRange.of(CalendarDate.of(start), CalendarDate.of(end)),
    IndexValue.of(value),
  );

const follow = ({
  index,
  intervals,
  steps,
}: {
  readonly index: EEconomicIndex;
  readonly intervals: readonly IndexValueInterval[];
  readonly steps: readonly (readonly [string, string])[];
}) =>
  IndexValuesUsedBuilder.build(
    { index, intervals },
    {
      index,
      steps: steps.map(([start, value]) =>
        ForecastStep.of(CalendarDate.of(start), IndexValue.of(value)),
      ),
    },
  );

const valueOn = (valuesUsed: IndexValuesUsed, date: string) =>
  valuesUsed
    .valueOver(
      CalendarDateRange.of(CalendarDate.of(date), CalendarDate.of(date)),
    )
    .value.value.toFixed();

// Published through Wednesday, 23 December 2026.
const PUBLISHED = [
  interval('2024-01-02', '2025-06-18', '0.1465'),
  interval('2025-06-19', '2026-12-23', '0.1365'),
];

describe('IndexValuesUsedBuilder', () => {
  it('repeats the last published value until the first step, then follows the steps', () => {
    const valuesUsed = follow({
      index: CDI,
      intervals: PUBLISHED,
      steps: [
        ['2027-07-01', '0.12'],
        ['2028-07-01', '0.09'],
      ],
    });

    expect(valuesUsed.repeated).toEqual(
      interval('2026-12-24', '2027-06-30', '0.1365'),
    );
    expect(valueOn(valuesUsed, '2025-01-02')).toBe('0.1465');
    expect(valueOn(valuesUsed, '2027-06-30')).toBe('0.1365');
    expect(valueOn(valuesUsed, '2027-07-01')).toBe('0.12');
    expect(valueOn(valuesUsed, '2028-07-01')).toBe('0.09');
    expect(valueOn(valuesUsed, '2050-01-03')).toBe('0.09');
  });

  it('holds the published rate over a step that passed while another is to come', () => {
    const valuesUsed = follow({
      index: CDI,
      intervals: PUBLISHED,
      steps: [
        ['2026-12-01', '0.12'],
        ['2027-07-01', '0.09'],
      ],
    });

    expect(valuesUsed.repeated).toEqual(
      interval('2026-12-24', '2027-06-30', '0.1365'),
    );
    expect(valueOn(valuesUsed, '2026-12-24')).toBe('0.1365');
    expect(valueOn(valuesUsed, '2027-07-01')).toBe('0.09');
  });

  it('follows the last step once every one passed, whatever rate was published', () => {
    const valuesUsed = follow({
      index: CDI,
      intervals: PUBLISHED,
      steps: [
        ['2025-01-02', '0.2'],
        ['2026-06-01', '0.11'],
      ],
    });

    expect(valuesUsed.repeated).toBeNull();
    expect(valueOn(valuesUsed, '2026-12-23')).toBe('0.1365');
    expect(valueOn(valuesUsed, '2026-12-24')).toBe('0.11');
    expect(valueOn(valuesUsed, '2040-01-02')).toBe('0.11');
  });

  it('starts a step on the day after the last published one without repeating it', () => {
    const valuesUsed = follow({
      index: CDI,
      intervals: PUBLISHED,
      steps: [['2026-12-24', '0.12']],
    });

    expect(valuesUsed.repeated).toBeNull();
    expect(valueOn(valuesUsed, '2026-12-24')).toBe('0.12');
  });

  it('counts a step on a weekend from the next business day', () => {
    // Saturday.
    const valuesUsed = follow({
      index: SELIC,
      intervals: PUBLISHED,
      steps: [['2026-12-26', '0.12']],
    });

    expect(valueOn(valuesUsed, '2026-12-24')).toBe('0.1365');
    expect(valueOn(valuesUsed, '2026-12-28')).toBe('0.12');
  });

  it('follows months for the IPCA, with the last one published until the first step', () => {
    const published = [
      interval('2026-10-01', '2026-10-31', '0.0058'),
      interval('2026-11-01', '2026-11-30', '0.0018'),
    ];

    const late = follow({
      index: IPCA,
      intervals: published,
      steps: [['2027-03-01', '0.0045']],
    });
    expect(late.repeated).toEqual(
      interval('2026-12-01', '2027-02-28', '0.0018'),
    );
    expect(valueOn(late, '2027-02-01')).toBe('0.0018');
    expect(valueOn(late, '2027-03-01')).toBe('0.0045');

    const onTime = follow({
      index: IPCA,
      intervals: published,
      steps: [['2026-12-01', '-0.001']],
    });
    expect(onTime.repeated).toBeNull();
    expect(valueOn(onTime, '2026-12-31')).toBe('-0.001');
    expect(valueOn(onTime, '2027-01-01')).toBe('-0.001');
  });

  it('follows the step in force after a month of the IPCA published with another value', () => {
    const valuesUsed = follow({
      index: IPCA,
      intervals: [interval('2026-11-01', '2026-11-30', '0.0018')],
      steps: [
        ['2026-10-01', '0.004'],
        ['2027-03-01', '0.0045'],
      ],
    });

    expect(valuesUsed.repeated).toBeNull();
    expect(valueOn(valuesUsed, '2026-11-01')).toBe('0.0018');
    expect(valueOn(valuesUsed, '2026-12-01')).toBe('0.004');
    expect(valueOn(valuesUsed, '2027-02-01')).toBe('0.004');
    expect(valueOn(valuesUsed, '2027-03-01')).toBe('0.0045');
  });

  it('refuses the published values of another index', () => {
    expect(() =>
      IndexValuesUsedBuilder.build(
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

describe('IndexValuesUsedBuilder, on the forecast of the market', () => {
  const PUBLISHED_CDI = { index: CDI, intervals: PUBLISHED };

  it('holds the last published value before the first survey', () => {
    const valuesUsed = IndexValuesUsedBuilder.build(
      PUBLISHED_CDI,
      unsurveyedMarketForecast(CDI),
    );

    expect(valueOn(valuesUsed, '2026-12-23')).toBe('0.1365');
    expect(valueOn(valuesUsed, '2045-06-12')).toBe('0.1365');
  });

  it('holds the published rate until the next change surveyed', () => {
    const history = {
      index: CDI,
      intervals: [interval('2026-09-17', '2026-11-05', '0.1365')],
    };

    const valuesUsed = IndexValuesUsedBuilder.build(
      history,
      focusForecast(CDI, '2026-10-30'),
    );

    // Copom kept the rate on 5 November, when the survey expected 13.40%.
    expect(valueOn(valuesUsed, '2026-11-06')).toBe('0.1365');
    expect(valueOn(valuesUsed, '2027-06-16')).toBe('0.1365');
    expect(valueOn(valuesUsed, '2027-06-17')).toBe('0.1315');
    expect(valueOn(valuesUsed, '2045-06-12')).toBe('0.099');
  });

  it('keeps a change surveyed for a later date when Copom moves the rate before', () => {
    const valuesUsed = IndexValuesUsedBuilder.build(
      {
        index: CDI,
        intervals: [
          ...PUBLISHED,
          interval('2027-05-04', '2027-06-10', '0.129'),
        ],
      },
      focusForecast(CDI, '2026-12-18'),
    );

    expect(valueOn(valuesUsed, '2027-06-11')).toBe('0.129');
    expect(valueOn(valuesUsed, '2027-08-04')).toBe('0.129');
    expect(valueOn(valuesUsed, '2027-08-05')).toBe('0.134');
  });

  it('holds the last value surveyed once no change is left', () => {
    const valuesUsed = IndexValuesUsedBuilder.build(
      {
        index: CDI,
        intervals: [interval('2030-12-05', '2032-01-02', '0.095')],
      },
      focusForecast(CDI, '2026-12-18'),
    );

    expect(valueOn(valuesUsed, '2032-01-02')).toBe('0.095');
    expect(valueOn(valuesUsed, '2032-01-05')).toBe('0.099');
  });

  it('expects something until the survey ends, unless the published values passed it', () => {
    const surveyEnd = CalendarDate.of('2031-12-31');
    const through = (publishedEnd: string, end: CalendarDate | null) =>
      IndexValuesUsedBuilder.build(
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
    const intervals = IndexValuesUsedBuilder.build(
      PUBLISHED_CDI,
      focusForecast(CDI, '2026-12-18'),
    ).intervalsUntil(CalendarDate.of('2031-12-31'));

    expect(intervals.slice(0, 2)).toEqual(PUBLISHED);
    expect(intervals.at(-1)).toEqual(
      interval('2030-12-05', '2031-12-31', '0.099'),
    );
  });
});
