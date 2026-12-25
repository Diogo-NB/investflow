import {
  CalendarDate,
  CalendarDateRange,
  EAppErrorCode,
  UtcInstant,
} from '@investflow/shared-domain';
import { CurveInterval } from '../../curves/curve-interval.vo';
import { EEconomicIndex } from '../../curves/economic-index.enum';
import { IndexValue } from '../../curves/index-value.vo';
import { ForecastStep } from '../forecast-step.vo';
import {
  IndexForecastValuesChanged,
  IndexForecastSurveyApplied,
} from '../index-forecast.events';
import {
  CreateIndexForecastProps,
  IndexForecast,
} from '../index-forecast.aggregate';
import { unsurveyedMarketForecast } from './market-forecast-fixture';

const { CDI, SELIC, IPCA } = EEconomicIndex;

const step = (startDate: string, value: string) =>
  ForecastStep.of(CalendarDate.of(startDate), IndexValue.of(value));

const create = (overrides: Partial<CreateIndexForecastProps> = {}) =>
  IndexForecast.create({
    ownerId: 'user-1',
    index: CDI,
    name: ' Queda lenta ',
    steps: [step('2027-07-01', '0.12'), step('2028-07-01', '0.09')],
    publishedThrough: CalendarDate.of('2026-12-22'),
    ...overrides,
  });

const months = (count: number) =>
  Array.from({ length: count }, (_, i) =>
    ForecastStep.of(
      CalendarDate.of('2027-01-01').addMonths(i),
      IndexValue.of('0.004'),
    ),
  );

const AT = UtcInstant.ofIso('2026-12-24T12:00:00Z');
// The index as it is published when a forecast changes.
const PUBLISHED_THROUGH = CalendarDate.of('2026-12-23');

describe('IndexForecast.create', () => {
  it('starts at revision 1, trims the name, and sorts the steps', () => {
    const later = step('2028-07-01', '0.09');
    const earlier = step('2027-07-01', '0.12');

    const forecast = create({ steps: [later, earlier] }).value;

    expect(forecast.name).toBe('Queda lenta');
    expect(forecast.steps).toEqual([earlier, later]);
    expect(forecast.revision).toBe(1);
  });

  it('accepts dates that already passed', () => {
    expect(create({ steps: [step('2020-01-02', '0.1')] }).isOk()).toBe(true);
  });

  it.each([
    ['a blank name', { name: '  ' }],
    ['no steps', { steps: [] }],
    [
      'two steps on one date',
      { steps: [step('2027-07-01', '0.12'), step('2027-07-01', '0.09')] },
    ],
    ['a negative CDI', { steps: [step('2027-07-01', '-0.01')] }],
    [
      'a negative SELIC',
      { index: SELIC, steps: [step('2027-07-01', '-0.01')] },
    ],
    [
      'an IPCA step in the middle of a month',
      { index: IPCA, steps: [step('2027-07-02', '0.004')] },
    ],
    [
      'more steps than the limit',
      { index: IPCA, steps: months(IndexForecast.STEP_LIMIT + 1) },
    ],
  ])('rejects %s', (_case, overrides) => {
    expect(create(overrides).error.code).toBe(
      EAppErrorCode.INVALID_INDEX_FORECAST,
    );
  });

  it('accepts deflation and as many steps as the limit', () => {
    expect(
      create({ index: IPCA, steps: [step('2027-07-01', '-0.002')] }).isOk(),
    ).toBe(true);
    expect(
      create({
        index: IPCA,
        steps: months(IndexForecast.STEP_LIMIT),
      }).isOk(),
    ).toBe(true);
  });
});

describe('IndexForecast.edit', () => {
  const saved = () => create().value.markPersisted();

  it('raises nothing when only the name changes', () => {
    const forecast = saved();

    forecast.edit({
      actorId: 'user-1',
      name: 'Queda rápida',
      publishedThrough: PUBLISHED_THROUGH,
      occurredAt: AT,
    });

    expect(forecast.name).toBe('Queda rápida');
    expect(forecast.revision).toBe(2);
    expect(forecast.valuesRevision).toBe(1);
    expect(forecast.valuesRevisionPublishedThrough?.toIsoString()).toBe(
      '2026-12-22',
    );
    expect(forecast.getDomainEvents()).toEqual([]);
  });

  it('raises the change of a step', () => {
    const forecast = saved();

    forecast.edit({
      actorId: 'user-1',
      steps: [step('2027-07-01', '0.11')],
      publishedThrough: PUBLISHED_THROUGH,
      occurredAt: AT,
    });

    expect(forecast.steps).toEqual([step('2027-07-01', '0.11')]);
    expect(forecast.revision).toBe(2);
    expect(forecast.valuesRevision).toBe(2);
    expect(forecast.valuesRevisionPublishedThrough).toEqual(PUBLISHED_THROUGH);
    expect(forecast.getDomainEvents()).toEqual([
      expect.any(IndexForecastValuesChanged),
    ]);
  });

  it('changes nothing when the content is the same, in any order', () => {
    const forecast = saved();

    forecast.edit({
      actorId: 'user-1',
      name: 'Queda lenta',
      steps: [...forecast.steps].reverse(),
      publishedThrough: PUBLISHED_THROUGH,
      occurredAt: AT,
    });

    expect(forecast.revision).toBe(1);
  });

  it('rejects invalid steps, changing nothing', () => {
    const forecast = saved();

    expect(
      forecast
        .edit({
          actorId: 'user-1',
          name: 'Outra',
          steps: [],
          publishedThrough: PUBLISHED_THROUGH,
          occurredAt: AT,
        })
        .isErr(),
    ).toBe(true);
    expect(forecast.name).toBe('Queda lenta');
    expect(forecast.revision).toBe(1);
  });

  it("refuses the market's to every user, changing nothing", () => {
    const market = unsurveyedMarketForecast(CDI);

    const result = market.edit({
      actorId: 'user-1',
      name: 'Outra',
      publishedThrough: PUBLISHED_THROUGH,
      occurredAt: AT,
    });

    expect(result.error.code).toBe(EAppErrorCode.INDEX_FORECAST_READ_ONLY);
    expect(market.name).toBe('Do mercado');
    expect(market.revision).toBe(1);
  });

  it("refuses another user's", () => {
    expect(
      saved().edit({
        actorId: 'user-2',
        name: 'Outra',
        publishedThrough: PUBLISHED_THROUGH,
        occurredAt: AT,
      }).error.code,
    ).toBe(EAppErrorCode.INDEX_FORECAST_READ_ONLY);
  });

  it('renames a stored forecast that has more steps than the limit', () => {
    const forecast = IndexForecast.reconstitute({
      id: 'forecast-1',
      ownerId: 'user-1',
      index: IPCA,
      name: 'Longa',
      steps: months(IndexForecast.STEP_LIMIT + 1),
      revision: 1,
      valuesRevision: 1,
      valuesRevisionPublishedThrough: null,
      survey: null,
      deletedAt: null,
    });

    expect(
      forecast
        .edit({
          actorId: 'user-1',
          name: 'Mais longa',
          publishedThrough: PUBLISHED_THROUGH,
          occurredAt: AT,
        })
        .isOk(),
    ).toBe(true);
  });
});

describe('IndexForecast', () => {
  it('reports the revision another edit already moved', () => {
    expect(create().value.assertRevision(2).error.code).toBe(
      EAppErrorCode.INDEX_FORECAST_REVISION_CONFLICT,
    );
  });

  it("of the market is seen by everyone, and a user's only by them", () => {
    const market = unsurveyedMarketForecast(CDI);
    const own = create().value;

    expect(market.isVisibleTo('user-1')).toBe(true);
    expect(own.isVisibleTo('user-1')).toBe(true);
    expect(own.isVisibleTo('user-2')).toBe(false);
  });
});

describe('IndexForecast.delete', () => {
  it('happens once', () => {
    const forecast = create().value.markPersisted();

    forecast.delete({ actorId: 'user-1', simulationCount: 0, occurredAt: AT });
    forecast.delete({
      actorId: 'user-1',
      simulationCount: 0,
      occurredAt: AT.addMs(1000),
    });

    expect(forecast.deletedAt).toEqual(AT);
    expect(forecast.revision).toBe(2);
  });

  it('is refused while simulations use it, saying how many', () => {
    const forecast = create().value.markPersisted();

    const { error } = forecast.delete({
      actorId: 'user-1',
      simulationCount: 2,
      occurredAt: AT,
    });

    expect(error.code).toBe(EAppErrorCode.INDEX_FORECAST_IN_USE);
    expect(error.kind).toBe('conflict');
    expect(error.metadata).toEqual({ simulationCount: 2 });
    expect(forecast.deletedAt).toBeNull();
    expect(forecast.revision).toBe(1);
  });

  it("of the market's is refused without telling how many simulations use it", () => {
    const market = unsurveyedMarketForecast(CDI);

    const { error } = market.delete({
      actorId: 'user-1',
      simulationCount: 37,
      occurredAt: AT,
    });

    expect(error.code).toBe(EAppErrorCode.INDEX_FORECAST_READ_ONLY);
    expect(error.metadata).toEqual({ id: market.id });
    expect(error.message).not.toContain('37');
    expect(market.deletedAt).toBeNull();
  });

  it("of another user's is refused", () => {
    expect(
      create().value.delete({
        actorId: 'user-2',
        simulationCount: 0,
        occurredAt: AT,
      }).error.code,
    ).toBe(EAppErrorCode.INDEX_FORECAST_READ_ONLY);
  });
});

describe('IndexForecast.applySurvey', () => {
  const median = (start: string, end: string, value: string) => ({
    period: CalendarDateRange.of(CalendarDate.of(start), CalendarDate.of(end)),
    value: IndexValue.of(value),
  });
  const SURVEY = [
    median('2026-12-01', '2026-12-31', '0.0041'),
    median('2027-01-01', '2027-12-31', '0.053765'),
  ];

  const surveyed = () => {
    const forecast = unsurveyedMarketForecast(IPCA);
    forecast.applySurvey({
      surveyDate: CalendarDate.of('2026-12-18'),
      medians: SURVEY,
      publishedThrough: PUBLISHED_THROUGH,
      occurredAt: AT,
    });
    return forecast;
  };

  it('replaces the steps and raises them with the medians as surveyed', () => {
    const forecast = surveyed();

    // 1.053765 ^ (1/12) - 1 = 0.00437366, to four places of a percentage.
    expect(forecast.steps).toEqual([
      step('2026-12-01', '0.0041'),
      step('2027-01-01', '0.004374'),
    ]);
    expect(forecast.survey?.date.toIsoString()).toBe('2026-12-18');
    expect(forecast.survey?.endDate.toIsoString()).toBe('2027-12-31');
    expect(forecast.revision).toBe(2);
    expect(forecast.valuesRevision).toBe(2);
    expect(forecast.valuesRevisionPublishedThrough).toEqual(PUBLISHED_THROUGH);
    expect(forecast.getDomainEvents()).toEqual([
      expect.any(IndexForecastValuesChanged),
      expect.objectContaining({
        eventType: 'IndexForecastSurveyApplied',
        aggregateId: forecast.id,
        index: 'IPCA',
        surveyDate: '2026-12-18',
        medians: [
          { startDate: '2026-12-01', endDate: '2026-12-31', value: '0.0041' },
          { startDate: '2027-01-01', endDate: '2027-12-31', value: '0.053765' },
        ],
      }),
    ]);
  });

  it.each(['2026-12-18', '2026-12-17'])(
    'ignores the survey of %s once it has a later or equal one',
    (surveyDate) => {
      const forecast = surveyed().markPersisted();

      const result = forecast.applySurvey({
        surveyDate: CalendarDate.of(surveyDate),
        medians: [median('2026-12-01', '2026-12-31', '0.09')],
        publishedThrough: PUBLISHED_THROUGH,
        occurredAt: AT,
      });

      expect(result.isOk()).toBe(true);
      expect(forecast.revision).toBe(2);
      expect(forecast.steps[0]).toEqual(step('2026-12-01', '0.0041'));
      expect(forecast.getDomainEvents()).toEqual([]);
    },
  );

  it('takes a newer survey that expects the same without changing a step', () => {
    const forecast = surveyed().markPersisted();

    forecast.applySurvey({
      surveyDate: CalendarDate.of('2026-12-21'),
      medians: SURVEY,
      publishedThrough: PUBLISHED_THROUGH,
      occurredAt: AT,
    });

    expect(forecast.survey?.date.toIsoString()).toBe('2026-12-21');
    expect(forecast.revision).toBe(3);
    expect(forecast.valuesRevision).toBe(2);
    // The CDI's forecast still has to take the newer survey of the SELIC's.
    expect(forecast.getDomainEvents()).toEqual([
      expect.any(IndexForecastSurveyApplied),
    ]);
  });

  it("refuses a survey on a user's forecast, changing nothing", () => {
    const forecast = create({
      index: IPCA,
      steps: [step('2027-07-01', '0.004')],
    }).value.markPersisted();

    const result = forecast.applySurvey({
      surveyDate: CalendarDate.of('2026-12-18'),
      medians: SURVEY,
      publishedThrough: PUBLISHED_THROUGH,
      occurredAt: AT,
    });

    expect(result.error.code).toBe(EAppErrorCode.INVALID_INDEX_FORECAST);
    expect(forecast.revision).toBe(1);
    expect(forecast.survey).toBeNull();
  });

  it('refuses a survey that says nothing about the index', () => {
    const refusal = (index: EEconomicIndex, medians: typeof SURVEY) =>
      unsurveyedMarketForecast(index).applySurvey({
        surveyDate: CalendarDate.of('2026-12-18'),
        medians,
        publishedThrough: PUBLISHED_THROUGH,
        occurredAt: AT,
      }).error.code;

    expect(refusal(CDI, [])).toBe(EAppErrorCode.INVALID_INDEX_FORECAST);
    // The IPCA needs a month surveyed on its own.
    expect(refusal(IPCA, [SURVEY[1]])).toBe(
      EAppErrorCode.INVALID_INDEX_FORECAST,
    );
  });
});

describe('IndexForecast.applyPublishedValues', () => {
  // The CDI at 13.65% through 22 December, then one rate per day published.
  const publishedCdi = (...rates: readonly string[]) => ({
    index: CDI,
    intervals: [
      CurveInterval.create(
        CalendarDateRange.of(
          CalendarDate.of('2026-01-02'),
          CalendarDate.of('2026-12-22'),
        ),
        IndexValue.of('0.1365'),
      ),
      ...rates.map((rate, i) => {
        const date = CalendarDate.of('2026-12-23').addDays(i);
        return CurveInterval.create(
          CalendarDateRange.of(date, date),
          IndexValue.of(rate),
        );
      }),
    ],
  });
  const forecastOf = (...steps: readonly ForecastStep[]) =>
    create({ steps }).value.markPersisted();

  it.each([
    ['the rate goes on until the next change', '0.1365', '2027-07-01'],
    ['the change expected comes', '0.134', '2026-12-23'],
  ])('changes nothing when %s', (_case, rate, startDate) => {
    const forecast = forecastOf(step(startDate, '0.134'));

    forecast.applyPublishedValues(publishedCdi(rate), AT);

    expect(forecast.revision).toBe(1);
    expect(forecast.valuesRevision).toBe(1);
    expect(forecast.valuesRevisionPublishedThrough?.toIsoString()).toBe(
      '2026-12-22',
    );
    expect(forecast.getDomainEvents()).toEqual([]);
  });

  it.each([
    ['another rate is published', '0.13', '2027-07-01'],
    ['the change expected does not come', '0.1365', '2026-12-23'],
  ])('raises both revisions once when %s', (_case, rate, startDate) => {
    const forecast = forecastOf(step(startDate, '0.134'));

    forecast.applyPublishedValues(publishedCdi(rate), AT);
    forecast.applyPublishedValues(publishedCdi(rate), AT);

    expect(forecast.revision).toBe(2);
    expect(forecast.valuesRevision).toBe(2);
    expect(forecast.valuesRevisionPublishedThrough).toEqual(PUBLISHED_THROUGH);
    expect(forecast.steps).toEqual([step(startDate, '0.134')]);
    expect(forecast.getDomainEvents()).toEqual([
      expect.any(IndexForecastValuesChanged),
    ]);
  });

  it('notices with the next value one it was never told of', () => {
    const forecast = forecastOf(step('2027-07-01', '0.12'));

    forecast.applyPublishedValues(publishedCdi('0.13', '0.13'), AT);

    expect(forecast.valuesRevision).toBe(2);
    expect(forecast.valuesRevisionPublishedThrough?.toIsoString()).toBe(
      '2026-12-24',
    );
  });

  it('takes the first values of an index that had none as a change', () => {
    const market = unsurveyedMarketForecast(CDI);

    market.applyPublishedValues(publishedCdi(), AT);

    expect(market.valuesRevision).toBe(2);
    expect(market.valuesRevisionPublishedThrough?.toIsoString()).toBe(
      '2026-12-22',
    );
  });
});
