import {
  CalendarDate,
  EAppErrorCode,
  UtcInstant,
} from '@investflow/shared-domain';
import { EEconomicIndex } from '../../curves/economic-index.enum';
import { IndexValue } from '../../curves/index-value.vo';
import { ForecastStep } from '../forecast-step.vo';
import { UserIndexForecastStepsChanged } from '../user-index-forecast.events';
import {
  CreateUserIndexForecastProps,
  UserIndexForecast,
} from '../user-index-forecast.aggregate';

const { CDI, SELIC, IPCA } = EEconomicIndex;

const step = (startDate: string, value: string) =>
  ForecastStep.of(CalendarDate.of(startDate), IndexValue.of(value));

const create = (overrides: Partial<CreateUserIndexForecastProps> = {}) =>
  UserIndexForecast.create({
    ownerId: 'user-1',
    index: CDI,
    name: ' Queda lenta ',
    steps: [step('2027-07-01', '0.12'), step('2028-07-01', '0.09')],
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

describe('UserIndexForecast.create', () => {
  it('starts at revision 1, trims the name, and sorts the steps', () => {
    const later = step('2028-07-01', '0.09');
    const earlier = step('2027-07-01', '0.12');

    const forecast = create({ steps: [later, earlier] }).value;

    expect(forecast.name).toBe('Queda lenta');
    expect(forecast.steps).toEqual([earlier, later]);
    expect(forecast.revision).toBe(1);
    expect(forecast.valuesRevision).toBe(1);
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
      { index: IPCA, steps: months(UserIndexForecast.STEP_LIMIT + 1) },
    ],
  ])('rejects %s', (_case, overrides) => {
    expect(create(overrides).error.code).toBe(
      EAppErrorCode.INVALID_USER_INDEX_FORECAST,
    );
  });

  it('accepts deflation and as many steps as the limit', () => {
    expect(
      create({ index: IPCA, steps: [step('2027-07-01', '-0.002')] }).isOk(),
    ).toBe(true);
    expect(
      create({
        index: IPCA,
        steps: months(UserIndexForecast.STEP_LIMIT),
      }).isOk(),
    ).toBe(true);
  });
});

describe('UserIndexForecast.edit', () => {
  const saved = () => create().value.markPersisted();

  it('keeps results current when only the name changes', () => {
    const forecast = saved();

    forecast.edit({ name: 'Queda rápida' }, AT);

    expect(forecast.name).toBe('Queda rápida');
    expect(forecast.revision).toBe(2);
    expect(forecast.valuesRevision).toBe(1);
    expect(forecast.getDomainEvents()).toEqual([]);
  });

  it('raises the values revision when a step changes', () => {
    const forecast = saved();

    forecast.edit({ steps: [step('2027-07-01', '0.11')] }, AT);

    expect(forecast.steps).toEqual([step('2027-07-01', '0.11')]);
    expect(forecast.revision).toBe(2);
    expect(forecast.valuesRevision).toBe(2);
    expect(forecast.getDomainEvents()).toEqual([
      expect.any(UserIndexForecastStepsChanged),
    ]);
  });

  it('changes nothing when the content is the same, in any order', () => {
    const forecast = saved();

    forecast.edit(
      {
        name: 'Queda lenta',
        steps: [...forecast.steps].reverse(),
      },
      AT,
    );

    expect(forecast.revision).toBe(1);
  });

  it('rejects invalid steps, changing nothing', () => {
    const forecast = saved();

    expect(forecast.edit({ name: 'Outra', steps: [] }, AT).isErr()).toBe(true);
    expect(forecast.name).toBe('Queda lenta');
    expect(forecast.revision).toBe(1);
  });

  it('renames a stored forecast that has more steps than the limit', () => {
    const forecast = UserIndexForecast.reconstitute({
      id: 'forecast-1',
      ownerId: 'user-1',
      index: IPCA,
      name: 'Longa',
      steps: months(UserIndexForecast.STEP_LIMIT + 1),
      revision: 1,
      valuesRevision: 1,
      deletedAt: null,
    });

    expect(forecast.edit({ name: 'Mais longa' }, AT).isOk()).toBe(true);
  });
});

describe('UserIndexForecast', () => {
  it('reports the revision another edit already moved', () => {
    expect(create().value.assertRevision(2).error.code).toBe(
      EAppErrorCode.USER_INDEX_FORECAST_REVISION_CONFLICT,
    );
  });

  it('is deleted once', () => {
    const forecast = create().value.markPersisted();

    forecast.delete(AT).delete(AT.addMs(1000));

    expect(forecast.deletedAt).toEqual(AT);
    expect(forecast.revision).toBe(2);
  });
});
