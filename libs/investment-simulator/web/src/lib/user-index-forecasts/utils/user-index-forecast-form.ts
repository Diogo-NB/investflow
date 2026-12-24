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
} from '../../curves/models/curve-terms';
import type { CurveDetail } from '../../curves/models/curve.types';
import { isIsoDate, nextDay, previousDay } from '../../dates/calendar-date';
import type { EconomicIndex } from '../../offers/models/offer-terms';
import type {
  ForecastStep,
  UserIndexForecastDetail,
  UserIndexForecastEdit,
  UserIndexForecastInput,
} from '../models/user-index-forecast.types';

export const STEP_LIMIT = 120;

export interface StepRow {
  // An ISO date, or MM/AAAA for monthly indexes; the raw text while invalid.
  start: string;
  // Percentage in the index's unit, as typed.
  value: string;
}

export interface UserIndexForecastFormValues {
  name: string;
  steps: StepRow[];
}

function rowDate(index: EconomicIndex, { start }: StepRow): string | null {
  if (isMonthly(index)) return parseMonthInput(start);
  return isIsoDate(start) ? start : null;
}

function dateProblem(
  index: EconomicIndex,
  row: StepRow,
  today: string,
): string | null {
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

export function userIndexForecastFormSchema(
  index: EconomicIndex,
  today: string,
) {
  return z
    .object({
      name: z
        .string()
        .refine((value) => value.trim() !== '', 'Informe o nome da previsão.')
        .refine((value) => value.length <= 100, 'Use até 100 caracteres.'),
      steps: z.array(z.object({ start: z.string(), value: z.string() })),
    })
    .superRefine(({ steps }, ctx) => {
      const report = (path: (string | number)[], message: string) =>
        ctx.addIssue({ code: 'custom', path, message });
      if (steps.length > STEP_LIMIT) {
        report(['steps'], `Uma previsão tem no máximo ${STEP_LIMIT} mudanças.`);
      }
      const seen = new Set<string>();
      steps.forEach((row, i) => {
        const startProblem = dateProblem(index, row, today);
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

/**
 * What the market expects, as rows to change. Its first stretch for the CDI
 * and the SELIC is the current rate, not a change: as a step it would override
 * a rate published differently the next day.
 */
export function marketSteps({
  index,
  intervals,
  forecast,
}: CurveDetail): StepRow[] {
  const [first, ...rest] = forecast?.intervals ?? [];
  if (!first) return [];
  const repeatsPublished =
    !isMonthly(index) && first.value === intervals.at(-1)?.value;
  return stepRows(index, repeatsPublished ? rest : [first, ...rest]);
}

export function userIndexForecastValues({
  index,
  name,
  steps,
}: UserIndexForecastDetail): UserIndexForecastFormValues {
  return { name, steps: stepRows(index, steps) };
}

/** Converts validated form values into the forecast's content. */
export function toUserIndexForecastInput(
  index: EconomicIndex,
  values: UserIndexForecastFormValues,
): UserIndexForecastInput {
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
export function userIndexForecastEdit(
  baseline: UserIndexForecastDetail,
  values: UserIndexForecastFormValues,
): UserIndexForecastEdit {
  const { index, revision } = baseline;
  const before = toUserIndexForecastInput(
    index,
    userIndexForecastValues(baseline),
  );
  const after = toUserIndexForecastInput(index, values);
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
  baseline: UserIndexForecastDetail,
  values: UserIndexForecastFormValues,
): boolean {
  try {
    return 'steps' in userIndexForecastEdit(baseline, values);
  } catch {
    return true;
  }
}

/**
 * The months a monthly forecast repeats the last published value for, because
 * its first step starts later. Null when there are none.
 */
export function repeatedMonths(
  index: EconomicIndex,
  rows: readonly StepRow[],
  publishedThrough: string,
): {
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

/**
 * For each row, whether its date passed: the latest one still gives the value
 * after the published ones, unless another starts right there.
 */
export function passedSteps(
  index: EconomicIndex,
  rows: readonly StepRow[],
  publishedThrough: string,
): readonly ('IN_FORCE' | 'NO_EFFECT' | null)[] {
  const dates = rows.map((row) => rowDate(index, row));
  const known = dates.filter((date) => date !== null);
  const inForce = known
    .filter((date) => date <= nextDay(publishedThrough))
    .sort()
    .at(-1);
  return dates.map((date) =>
    date === null || date > publishedThrough
      ? null
      : date === inForce
        ? 'IN_FORCE'
        : 'NO_EFFECT',
  );
}

export function stepCountText(count: number): string {
  return count === 1 ? '1 mudança' : `${count} mudanças`;
}

export function stepStartText(index: EconomicIndex, startDate: string): string {
  return `a partir de ${formatIndexDate(index, startDate)}`;
}

const INDEX_PARAM = 'indice';

export function newUserIndexForecastPath(index: EconomicIndex): string {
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
