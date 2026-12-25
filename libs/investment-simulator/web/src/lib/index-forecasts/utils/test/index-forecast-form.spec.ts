import type { EconomicIndex } from '../../../offers/models/offer-terms';
import type { IndexForecastDetail } from '../../models/index-forecast.types';
import {
  blankSteps,
  changesSteps,
  expectedStepRows,
  parseForecastIndex,
  hasPassed,
  surveyedIntervals,
  repeatedMonths,
  repeatedMonthsText,
  STEP_LIMIT,
  toIndexForecastInput,
  indexForecastEdit,
  indexForecastFormSchema,
  indexForecastValues,
  type StepRow,
  type IndexForecastFormValues,
} from '../index-forecast-form';

const TODAY = '2026-12-24';

const step = (start: string, value: string): StepRow => ({ start, value });

function problems({
  index,
  values,
  baseline = null,
}: {
  index: EconomicIndex;
  values: IndexForecastFormValues;
  baseline?: IndexForecastDetail | null;
}) {
  const parsed = indexForecastFormSchema({
    index,
    baseline,
    today: TODAY,
  }).safeParse(values);
  return parsed.success
    ? {}
    : Object.fromEntries(
        parsed.error.issues.map(({ path, message }) => [
          path.join('.'),
          message,
        ]),
      );
}

const saved: IndexForecastDetail = {
  id: 'forecast',
  index: 'CDI',
  name: 'Queda lenta',
  origin: 'OWN',
  revision: 3,
  survey: null,
  steps: [
    { startDate: '2027-07-01', value: '0.115' },
    { startDate: '2028-07-01', value: '0.09' },
  ],
  valuesUsed: {
    publishedThrough: '2026-12-23',
    published: [],
    repeated: null,
    expected: [],
  },
  heldValue: { value: '0.09', annualEquivalent: '0.09' },
};

describe('indexForecastFormSchema', () => {
  it('accepts dates for a daily index and months for the IPCA', () => {
    expect(
      problems({
        index: 'CDI',
        values: { name: 'x', steps: [step('2027-07-01', '11,5')] },
      }),
    ).toEqual({});
    expect(
      problems({
        index: 'IPCA',
        values: { name: 'x', steps: [step('07/2027', '-0,1')] },
      }),
    ).toEqual({});
  });

  it('explains what is missing or malformed on its own field', () => {
    expect(
      problems({
        index: 'CDI',
        values: { name: ' ', steps: [step('', ''), step('x', '1')] },
      }),
    ).toMatchObject({
      name: 'Informe o nome da previsão.',
      'steps.0.start': 'Informe a data.',
      'steps.0.value': expect.any(String),
      'steps.1.start': 'Informe uma data válida no formato DD/MM/AAAA.',
    });
    expect(
      problems({
        index: 'IPCA',
        values: { name: 'x', steps: [step('13/2027', '0,4')] },
      }),
    ).toEqual({
      'steps.0.start': 'Informe um mês válido no formato MM/AAAA.',
    });
    expect(
      problems({
        index: 'CDI',
        values: { name: 'x', steps: [step('2200-01-01', '9')] },
      }),
    ).toHaveProperty(['steps.0.start']);
  });

  it('reports a repeated date on the later row', () => {
    const steps = [step('2027-07-01', '11'), step('2027-07-01', '9')];
    expect(problems({ index: 'CDI', values: { name: 'x', steps } })).toEqual({
      'steps.1.start': 'Já há uma mudança nesta data.',
    });
  });

  it('limits the number of changes', () => {
    const steps = Array.from({ length: STEP_LIMIT + 1 }, (_, i) =>
      step(
        `${2027 + Math.floor(i / 12)}-${`${(i % 12) + 1}`.padStart(2, '0')}-01`,
        '9',
      ),
    );
    expect(problems({ index: 'CDI', values: { name: 'x', steps } })).toEqual({
      steps: 'Uma previsão tem no máximo 120 mudanças.',
    });
    expect(
      problems({ index: 'CDI', values: { name: 'x', steps: steps.slice(1) } }),
    ).toEqual({});
  });

  it('lets a longer forecast be renamed, but not changed', () => {
    const longer: IndexForecastDetail = {
      ...saved,
      steps: Array.from({ length: STEP_LIMIT + 1 }, (_, i) => ({
        startDate: `${2027 + Math.floor(i / 12)}-${`${(i % 12) + 1}`.padStart(2, '0')}-01`,
        value: '0.09',
      })),
    };
    const renamed = { ...indexForecastValues(longer), name: 'Outro nome' };
    expect(
      problems({ index: 'CDI', values: renamed, baseline: longer }),
    ).toEqual({});

    const [first, ...others] = renamed.steps;
    expect(
      problems({
        index: 'CDI',
        values: { ...renamed, steps: [{ ...first, value: '8' }, ...others] },
        baseline: longer,
      }),
    ).toHaveProperty('steps');
  });
});

describe('first rows', () => {
  it('starts a blank IPCA forecast at the first unpublished month', () => {
    expect(blankSteps('IPCA', '2026-11-30')).toEqual([step('12/2026', '')]);
    expect(blankSteps('CDI', '2026-12-23')).toEqual([step('', '')]);
  });

  it('starts from what the market still expects, past changes left out', () => {
    const surveyed: IndexForecastDetail = {
      ...saved,
      steps: [{ startDate: '2026-12-10', value: '0.13' }, ...saved.steps],
      valuesUsed: {
        ...saved.valuesUsed,
        expected: [
          { startDate: '2027-07-01', endDate: '2028-06-30', value: '0.115' },
          { startDate: '2028-07-01', endDate: null, value: '0.09' },
        ],
      },
    };
    expect(expectedStepRows(surveyed)).toEqual([
      step('2027-07-01', '11,5'),
      step('2028-07-01', '9'),
    ]);
    expect(expectedStepRows(saved)).toEqual([]);
  });
});

it("ends the market's values with its survey", () => {
  const repeated = {
    startDate: '2026-12-24',
    endDate: '2027-06-30',
    value: '0.1365',
  };
  const last = { startDate: '2027-07-01', value: '0.115' };
  const intervals = (endDate: string | null) =>
    surveyedIntervals({
      ...saved,
      valuesUsed: {
        ...saved.valuesUsed,
        repeated,
        expected: [{ ...last, endDate }],
      },
    });

  expect(intervals('2031-12-31')).toEqual([
    repeated,
    { ...last, endDate: '2031-12-31' },
  ]);
  // The survey ended before the published values did.
  expect(intervals(null)).toEqual([repeated]);
});

describe('saving', () => {
  it('sends the steps in date order, as fractions', () => {
    expect(
      toIndexForecastInput('IPCA', {
        name: ' Alta ',
        steps: [step('03/2027', '0,5'), step('12/2026', '0,4')],
      }),
    ).toEqual({
      index: 'IPCA',
      name: 'Alta',
      steps: [
        { startDate: '2026-12-01', value: '0.004' },
        { startDate: '2027-03-01', value: '0.005' },
      ],
    });
  });

  it('edits only what changed', () => {
    const values = indexForecastValues(saved);
    expect(indexForecastEdit(saved, values)).toEqual({ revision: 3 });

    const renamed = { ...values, name: 'Outra' };
    expect(indexForecastEdit(saved, renamed)).toEqual({
      revision: 3,
      name: 'Outra',
    });
    expect(changesSteps(saved, renamed)).toBe(false);
    // Rows in another order are the same forecast.
    const reordered = { ...values, steps: [...values.steps].reverse() };
    expect(changesSteps(saved, reordered)).toBe(false);

    const moved = { ...values, steps: [values.steps[0]] };
    expect(indexForecastEdit(saved, moved)).toEqual({
      revision: 3,
      steps: [{ startDate: '2027-07-01', value: '0.115' }],
    });
    // Rows still being typed.
    expect(changesSteps(saved, { ...values, steps: [step('', '')] })).toBe(
      true,
    );
  });
});

describe('the published values and the first change', () => {
  it('finds the months an IPCA forecast repeats the last value for', () => {
    const rows = [step('05/2027', '0,4'), step('03/2027', '0,5')];
    expect(
      repeatedMonths({ index: 'IPCA', rows, publishedThrough: '2026-11-30' }),
    ).toEqual({
      row: 1,
      first: '12/2026',
      last: '02/2027',
    });
    expect(
      repeatedMonths({
        index: 'IPCA',
        rows: [step('12/2026', '')],
        publishedThrough: '2026-11-30',
      }),
    ).toBeNull();
    // A rate held until it changes is what a daily index does.
    expect(
      repeatedMonths({
        index: 'CDI',
        rows: [step('2027-07-01', '9')],
        publishedThrough: '2026-12-23',
      }),
    ).toBeNull();
  });

  it('says for which months, one or many', () => {
    expect(
      repeatedMonthsText(
        { first: '12/2026', last: '02/2027' },
        '1,2% em 11/2026',
      ),
    ).toBe(
      'De 12/2026 a 02/2027 a previsão repete o último IPCA publicado, 1,2% em 11/2026.',
    );
    expect(
      repeatedMonthsText({ first: '12/2026', last: '12/2026' }, '1,2%'),
    ).toMatch(/^Em 12\/2026 a previsão/);
  });

  it('tells which changes already have published values', () => {
    const passed = (index: EconomicIndex, start: string) =>
      hasPassed({
        index,
        row: step(start, '12'),
        publishedThrough: '2026-11-30',
      });

    expect(passed('CDI', '2026-11-30')).toBe(true);
    expect(passed('CDI', '2026-12-01')).toBe(false);
    expect(passed('IPCA', '11/2026')).toBe(true);
    expect(passed('IPCA', '12/2026')).toBe(false);
    expect(passed('CDI', '')).toBe(false);
  });
});

it('takes only the indexes a forecast can be of', () => {
  expect(parseForecastIndex(new URLSearchParams('indice=IPCA'))).toBe('IPCA');
  expect(parseForecastIndex(new URLSearchParams('indice=USD'))).toBeNull();
  expect(parseForecastIndex(new URLSearchParams())).toBeNull();
});
