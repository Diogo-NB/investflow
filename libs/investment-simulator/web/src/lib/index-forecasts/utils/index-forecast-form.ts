import { z } from 'zod';
import {
  isInAcceptedYears,
  outsideAcceptedYearsMessage,
} from '../../business-calendar/business-calendar';
import {
  formatIndexDate,
  indexPercentInput,
  indexPercentProblem,
  isMonthly,
  monthInput,
  parseIndexPercent,
  parseMonthInput,
} from '../../index-values/models/index-value-terms';
import type { IndexValueInterval } from '../../index-values/models/index-value.types';
import { isIsoDate, nextDay, previousDay } from '../../dates/calendar-date';
import type { EconomicIndex } from '../../offers/models/offer-terms';
import type {
  ForecastStep,
  IndexForecastDetail,
  IndexForecastEdit,
  IndexForecastInput,
} from '../models/index-forecast.types';

export const STEP_LIMIT = 120;

export interface StepRow {
  // An ISO date, or MM/AAAA for monthly indexes; the raw text while invalid.
  start: string;
  // Percentage in the index's unit, as typed.
  value: string;
}

export interface IndexForecastFormValues {
  name: string;
  steps: StepRow[];
}

function rowDate(index: EconomicIndex, { start }: StepRow): string | null {
  if (isMonthly(index)) return parseMonthInput(start);
  return isIsoDate(start) ? start : null;
}

function dateProblem({
  index,
  row,
  today,
}: {
  readonly index: EconomicIndex;
  readonly row: StepRow;
  readonly today: string;
}): string | null {
  const monthly = isMonthly(index);
  if (row.start.trim() === '') {
    return monthly ? 'Informe o mês.' : 'Informe a data.';
  }
  const date = rowDate(index, row);
  if (!date) {
    return monthly
      ? 'Informe um mês válido no formato MM/AAAA.'
      : 'Informe uma data válida no formato DD/MM/AAAA.';
  }
  return isInAcceptedYears(date, today)
    ? null
    : outsideAcceptedYearsMessage(today);
}

export function indexForecastFormSchema({
  index,
  baseline,
  today,
}: {
  readonly index: EconomicIndex;
  // Null for a new forecast.
  readonly baseline: IndexForecastDetail | null;
  readonly today: string;
}) {
  return z
    .object({
      name: z
        .string()
        .refine((value) => value.trim() !== '', 'Informe o nome da previsão.')
        .refine((value) => value.length <= 100, 'Use até 100 caracteres.'),
      steps: z.array(z.object({ start: z.string(), value: z.string() })),
    })
    .superRefine((values, ctx) => {
      const { steps } = values;
      const report = (path: (string | number)[], message: string) =>
        ctx.addIssue({ code: 'custom', path, message });
      // One from before the limit keeps its changes, and can be renamed.
      if (
        steps.length > STEP_LIMIT &&
        (baseline === null || changesSteps(baseline, values))
      ) {
        report(['steps'], `Uma previsão tem no máximo ${STEP_LIMIT} mudanças.`);
      }
      const seen = new Set<string>();
      steps.forEach((row, i) => {
        const startProblem = dateProblem({ index, row, today });
        const valueProblem = indexPercentProblem(index, row.value);
        if (startProblem) report(['steps', i, 'start'], startProblem);
        if (valueProblem) report(['steps', i, 'value'], valueProblem);
        const date = rowDate(index, row);
        if (!date) return;
        if (seen.has(date)) {
          report(
            ['steps', i, 'start'],
            isMonthly(index)
              ? 'Já há uma mudança neste mês.'
              : 'Já há uma mudança nesta data.',
          );
        }
        seen.add(date);
      });
    });
}

/**
 * The rows of an editor started blank. For a monthly index the first month not
 * yet published is filled in: until its first step a forecast repeats the last
 * value, and one unusual month would count for several.
 */
export function blankSteps(
  index: EconomicIndex,
  publishedThrough: string,
): StepRow[] {
  return [
    {
      start: isMonthly(index) ? monthInput(nextDay(publishedThrough)) : '',
      value: '',
    },
  ];
}

export function stepRows(
  index: EconomicIndex,
  steps: readonly ForecastStep[],
): StepRow[] {
  return steps.map(({ startDate, value }) => ({
    start: isMonthly(index) ? monthInput(startDate) : startDate,
    value: indexPercentInput(value),
  }));
}

/** What a forecast still expects after the published values, as rows to change. */
export function expectedStepRows({
  index,
  valuesUsed,
}: IndexForecastDetail): StepRow[] {
  return stepRows(index, valuesUsed.expected);
}

/** What the market expects after the published values, until its survey's end. */
export function surveyedIntervals({
  valuesUsed: { repeated, expected },
}: IndexForecastDetail): IndexValueInterval[] {
  return [
    ...(repeated ? [repeated] : []),
    ...expected.flatMap(({ endDate, ...interval }) =>
      endDate === null ? [] : { ...interval, endDate },
    ),
  ];
}

export function indexForecastValues({
  index,
  name,
  steps,
}: IndexForecastDetail): IndexForecastFormValues {
  return { name, steps: stepRows(index, steps) };
}

/** Converts validated form values into the forecast's content. */
export function toIndexForecastInput(
  index: EconomicIndex,
  values: IndexForecastFormValues,
): IndexForecastInput {
  const steps = values.steps.map((row): ForecastStep => {
    const startDate = rowDate(index, row);
    const value = parseIndexPercent(index, row.value);
    if (!startDate || value === null) {
      throw new Error('Form values must be validated first');
    }
    return { startDate, value };
  });
  return {
    index,
    name: values.name.trim(),
    steps: steps.sort((a, b) => a.startDate.localeCompare(b.startDate)),
  };
}

/** The fields that differ from the forecast the editor started from. */
export function indexForecastEdit(
  baseline: IndexForecastDetail,
  values: IndexForecastFormValues,
): IndexForecastEdit {
  const { index, revision } = baseline;
  const before = toIndexForecastInput(index, indexForecastValues(baseline));
  const after = toIndexForecastInput(index, values);
  return {
    revision,
    ...(before.name !== after.name ? { name: after.name } : {}),
    ...(JSON.stringify(before.steps) !== JSON.stringify(after.steps)
      ? { steps: after.steps }
      : {}),
  };
}

/** Whether saving would recalculate; rows not yet valid count as a change. */
export function changesSteps(
  baseline: IndexForecastDetail,
  values: IndexForecastFormValues,
): boolean {
  try {
    return 'steps' in indexForecastEdit(baseline, values);
  } catch {
    return true;
  }
}

/**
 * The months a monthly forecast repeats the last published value for, because
 * its first step starts later. Null when there are none.
 */
export function repeatedMonths({
  index,
  rows,
  publishedThrough,
}: {
  readonly index: EconomicIndex;
  readonly rows: readonly StepRow[];
  readonly publishedThrough: string;
}): {
  readonly row: number;
  readonly first: string;
  readonly last: string;
} | null {
  if (!isMonthly(index)) return null;
  const first = nextDay(publishedThrough);
  const [earliest] = rows
    .map((row, i) => ({ row: i, date: rowDate(index, row) }))
    .filter((step): step is { row: number; date: string } => !!step.date)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (!earliest || earliest.date <= first) return null;
  return {
    row: earliest.row,
    first: monthInput(first),
    last: monthInput(previousDay(earliest.date)),
  };
}

/** What the last published value is repeated for, as a sentence. */
export function repeatedMonthsText(
  { first, last }: { readonly first: string; readonly last: string },
  lastPublished: string,
): string {
  const months = first === last ? `Em ${first}` : `De ${first} a ${last}`;
  return `${months} a previsão repete o último IPCA publicado, ${lastPublished}.`;
}

/** Whether the index already has published values for the row's date. */
export function hasPassed({
  index,
  row,
  publishedThrough,
}: {
  readonly index: EconomicIndex;
  readonly row: StepRow;
  readonly publishedThrough: string;
}): boolean {
  const date = rowDate(index, row);
  return date !== null && date <= publishedThrough;
}

export function stepCountText(count: number): string {
  return count === 1 ? '1 mudança' : `${count} mudanças`;
}

export function stepStartText(index: EconomicIndex, startDate: string): string {
  return `a partir de ${formatIndexDate(index, startDate)}`;
}

const INDEX_PARAM = 'indice';

export function newIndexForecastPath(index: EconomicIndex): string {
  return `/previsoes/nova?${INDEX_PARAM}=${index}`;
}

export function parseForecastIndex(
  params: URLSearchParams,
): EconomicIndex | null {
  const index = params.get(INDEX_PARAM);
  return index === 'CDI' || index === 'SELIC' || index === 'IPCA'
    ? index
    : null;
}
