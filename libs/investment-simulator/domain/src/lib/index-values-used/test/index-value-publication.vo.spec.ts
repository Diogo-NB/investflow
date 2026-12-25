import {
  BusinessDayCalendar,
  CalendarDate,
  CalendarDateRange,
  CalendarMonth,
} from '@investflow/shared-domain';
import { IndexValueInterval } from '../../index-histories/index-value-interval.vo';
import { EEconomicIndex } from '../../index-histories/economic-index.enum';
import { INDEX_VALUE_CONVENTIONS } from '../../index-histories/index-value-convention.domain-service';
import { IndexValue } from '../../index-histories/index-value.vo';
import type { TargetSelicSurveyDate } from '../../index-histories/test/target-selic-survey-fixture';
import { ForecastStep } from '../../index-forecasts/forecast-step.vo';
import {
  focusForecast,
  surveyedMarketForecast,
  unsurveyedMarketForecast,
} from '../../index-forecasts/test/market-forecast-fixture';
import {
  type ExpectedIndexSteps,
  IndexValuesUsedBuilder,
  type PublishedIndexIntervals,
} from '../index-values-used-builder.domain-service';
import { IndexValuePublication } from '../index-value-publication.vo';

const { CDI, IPCA } = EEconomicIndex;
const day = (iso: string) => CalendarDate.of(iso);
const rate = (value: string) => IndexValue.of(value);

const publishedUntil = ({
  index,
  start,
  end,
  value,
}: {
  readonly index: EEconomicIndex;
  readonly start: string;
  readonly end: string;
  readonly value: string;
}): PublishedIndexIntervals => ({
  index,
  intervals: [
    IndexValueInterval.create(
      CalendarDateRange.of(day(start), day(end)),
      rate(value),
    ),
  ],
});

const lastDateOf = ({ intervals }: PublishedIndexIntervals) =>
  intervals[intervals.length - 1].range.end;

function publish({
  history,
  referenceDate,
  value,
}: {
  readonly history: PublishedIndexIntervals;
  readonly referenceDate: CalendarDate;
  readonly value: IndexValue;
}): PublishedIndexIntervals {
  const last = history.intervals[history.intervals.length - 1];
  return {
    index: history.index,
    intervals: [
      ...history.intervals.slice(0, -1),
      ...INDEX_VALUE_CONVENTIONS[history.index].continueInterval(last, {
        referenceDate,
        value,
      }).value,
    ],
  };
}

const expectedOver = ({
  history,
  forecast,
  period,
}: {
  readonly history: PublishedIndexIntervals;
  readonly forecast: ExpectedIndexSteps;
  readonly period: CalendarDateRange;
}) => IndexValuesUsedBuilder.build(history, forecast).valueOver(period).value;

const steps = (
  ...all: readonly (readonly [string, string])[]
): ExpectedIndexSteps => ({
  index: CDI,
  steps: all.map(([startDate, value]) =>
    ForecastStep.of(day(startDate), rate(value)),
  ),
});

// The same numbers in every run.
function randomNumbers(seed: number) {
  let state = seed;
  const next = () =>
    (state = (state * 1103515245 + 12345) % 2147483648) / 2147483648;
  return {
    next,
    pick: <T>(values: readonly T[]) =>
      values[Math.floor(next() * values.length)],
  };
}

describe('IndexValuePublication', () => {
  // Published through Wednesday, 23 December 2026.
  const PUBLISHED = publishedUntil({
    index: CDI,
    start: '2026-01-02',
    end: '2026-12-23',
    value: '0.1365',
  });

  it.each([
    ['repeats the rate before a change to come', '0.1365', '2027-08-05', false],
    ['brings the change expected that day', '0.134', '2026-12-24', false],
    ['moves the rate before a change to come', '0.134', '2027-08-05', true],
    ['misses the change expected that day', '0.1365', '2026-12-24', true],
    [
      'differs from the last change, already past',
      '0.1365',
      '2026-12-01',
      true,
    ],
    ['equals the last change, already past', '0.134', '2026-12-01', false],
  ])('when it %s', (_case, published, startDate, isChanged) => {
    const publication = IndexValuePublication.of(
      publish({
        history: PUBLISHED,
        referenceDate: day('2026-12-24'),
        value: rate(published),
      }),
      day('2026-12-23'),
    );

    expect(publication.changesValuesOn(steps([startDate, '0.134']))).toBe(
      isChanged,
    );
  });

  it('compares rates by business day', () => {
    // 1 August 2027 is a Sunday.
    const history = publishedUntil({
      index: CDI,
      start: '2026-01-02',
      end: '2027-07-30',
      value: '0.1365',
    });
    const publication = IndexValuePublication.of(
      publish({
        history,
        referenceDate: day('2027-08-02'),
        value: rate('0.09'),
      }),
      day('2027-07-30'),
    );

    expect(publication.changesValuesOn(steps(['2027-08-01', '0.09']))).toBe(
      false,
    );
  });

  it('takes several days at once, from the last date before them', () => {
    const later = ['2026-12-24', '2026-12-28', '2026-12-29'].reduce(
      (history, date) =>
        publish({
          history,
          referenceDate: day(date),
          value: rate(date < '2026-12-28' ? '0.1365' : '0.13'),
        }),
      PUBLISHED,
    );
    const publication = IndexValuePublication.of(later, day('2026-12-23'));

    expect(publication.changesValuesOn(steps(['2026-12-29', '0.13']))).toBe(
      true,
    );
    expect(
      publication.changesValuesOn(
        steps(['2026-12-28', '0.13'], ['2027-08-05', '0.12']),
      ),
    ).toBe(false);
  });

  it('changes nothing on a market never surveyed while the rate holds', () => {
    const unsurveyed = unsurveyedMarketForecast(CDI);
    const changes = (value: string) =>
      IndexValuePublication.of(
        publish({
          history: PUBLISHED,
          referenceDate: day('2026-12-24'),
          value: rate(value),
        }),
        day('2026-12-23'),
      ).changesValuesOn(unsurveyed);

    expect(changes('0.1365')).toBe(false);
    expect(changes('0.134')).toBe(true);
  });
});

describe('IndexValuePublication, replayed over the Focus surveys', () => {
  const SURVEYS: readonly (readonly [TargetSelicSurveyDate, string, string])[] =
    [
      ['2026-07-10', '2026-07-14', '0.1415'],
      ['2026-07-31', '2026-08-05', '0.1415'],
      ['2026-10-30', '2026-11-04', '0.1365'],
      ['2026-12-18', '2026-12-23', '0.1365'],
    ];

  // Publishes every business day until the last change surveyed.
  function replay(
    [surveyDate, publishedThrough, published]: (typeof SURVEYS)[number],
    rateOn: (date: CalendarDate, expected: IndexValue) => IndexValue,
  ) {
    const forecast = focusForecast(CDI, surveyDate);
    const [lastStep] = forecast.steps.slice(-1);
    let history = publishedUntil({
      index: CDI,
      start: '2026-01-02',
      end: publishedThrough,
      value: published,
    });
    const days = BusinessDayCalendar.businessDaysIn(
      CalendarDateRange.of(
        day(publishedThrough).addDays(1),
        lastStep.startDate,
      ),
    );
    return days.map((date) => {
      const expected = expectedOver({
        history,
        forecast,
        period: CalendarDateRange.of(date, date),
      });
      const value = rateOn(date, expected);
      const previous = lastDateOf(history);
      history = publish({ history, referenceDate: date, value });
      const isChanged = IndexValuePublication.of(
        history,
        previous,
      ).changesValuesOn(forecast);
      return { date, isExpected: value.equals(expected), isChanged };
    });
  }

  it.each(SURVEYS)(
    'changes nothing while Copom decides as surveyed on %s',
    (...survey) => {
      const days = replay(survey, (_date, expected) => expected);

      expect(days.length).toBeGreaterThan(800);
      expect(days.filter(({ isChanged }) => isChanged)).toEqual([]);
    },
  );

  it.each(SURVEYS)(
    'after the survey of %s, changes exactly on the days that surprise it',
    (...survey) => {
      const random = randomNumbers(7);
      let inForce = rate(survey[2]);
      let surprises = 0;

      const days = replay(survey, (_date, expected) => {
        const isDecision = !expected.equals(inForce);
        if (random.next() < (isDecision ? 0.5 : 0.01)) {
          inForce = rate(random.pick(['0.1415', '0.1365', '0.129', '0.1065']));
        } else if (isDecision) {
          inForce = expected;
        }
        if (!inForce.equals(expected)) surprises++;
        return inForce;
      });

      expect(surprises).toBeGreaterThan(5);
      expect(
        days.filter(({ isExpected, isChanged }) => isExpected === isChanged),
      ).toEqual([]);
    },
  );

  it('follows the months of an IPCA survey, changing only on a surprise', () => {
    const forecast = surveyedMarketForecast({
      index: IPCA,
      surveyDate: '2026-12-18',
      medians: [
        ...['0.0041', '0.005', '0.0062', '0.0035'].map((value, i) => ({
          period: CalendarMonth.containing(day('2026-12-01').addMonths(i)).days,
          value: rate(value),
        })),
        ...['0.053765', '0.041', '0.038'].map((value, i) => ({
          period: CalendarDateRange.of(
            day(`${2027 + i}-01-01`),
            day(`${2027 + i}-12-31`),
          ),
          value: rate(value),
        })),
      ],
    });
    const random = randomNumbers(11);
    let history = publishedUntil({
      index: IPCA,
      start: '2026-11-01',
      end: '2026-11-30',
      value: '0.0018',
    });

    for (let i = 0; i < 36; i++) {
      const month = CalendarMonth.containing(
        day('2026-12-01').addMonths(i),
      ).days;
      const expected = expectedOver({ history, forecast, period: month });
      const value = random.next() < 0.7 ? expected : rate('-0.0011');
      const previous = lastDateOf(history);
      history = publish({ history, referenceDate: month.start, value });

      expect(
        IndexValuePublication.of(history, previous).changesValuesOn(forecast),
      ).toBe(!value.equals(expected));
    }
  });

  it('never changes a forecast with a change to come when every day went as it expected', () => {
    const random = randomNumbers(3);
    const RATES = ['0.1365', '0.12', '0.09'];
    const days = BusinessDayCalendar.businessDaysIn(
      CalendarDateRange.of(day('2027-01-04'), day('2028-12-29')),
    );

    for (let run = 0; run < 2_000; run++) {
      const first = Math.floor(random.next() * 400);
      const before = publishedUntil({
        index: CDI,
        start: '2026-01-02',
        end: days[first].toIsoString(),
        value: '0.1365',
      });
      // On any day of the week, around the days published.
      const forecast: ExpectedIndexSteps = {
        index: CDI,
        steps: [-6, -1, 2, 5, 60].map((offset) =>
          ForecastStep.of(
            days[first].addDays(offset + Math.floor(random.next() * 3)),
            rate(random.pick(RATES)),
          ),
        ),
      };
      let after = before;
      for (const date of days.slice(first + 1, first + 6)) {
        after = publish({
          history: after,
          referenceDate: date,
          value: expectedOver({
            history: before,
            forecast,
            period: CalendarDateRange.of(date, date),
          }),
        });
      }

      expect(
        IndexValuePublication.of(after, lastDateOf(before)).changesValuesOn(
          forecast,
        ),
      ).toBe(false);
    }
  });
});
