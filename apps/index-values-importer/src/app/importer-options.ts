import { EPublishedIndex } from '@investflow/market-data-domain';
import { CalendarDate } from '@investflow/shared-domain';

const INDEX_OPTION = '--index=';
const START_DATE_OPTION = '--start-date=';
const END_DATE_OPTION = '--end-date=';
const OPTIONS = [INDEX_OPTION, START_DATE_OPTION, END_DATE_OPTION];

const USAGE = `Usage: node main.js --index=${Object.values(EPublishedIndex).join('|')} [--start-date=YYYY-MM-DD] [--end-date=YYYY-MM-DD]

Imports the values the Banco Central published for one index.
--start-date sets the first date to import. Without it, the import starts the
day after the last stored value, and fails if the index has none. A date
already stored fails the import.
--end-date sets the last date to import, included. Without it, or when it is in
the future, the import goes through today. One before the first date still to
import imports nothing.
An IPCA value is dated the first day of its month: a later --start-date starts
with the next month, and any --end-date in a month includes it.`;

export interface ImporterOptions {
  readonly index: EPublishedIndex;
  readonly startDate: CalendarDate | null;
  readonly endDate: CalendarDate | null;
}

export function parseImporterOptions(args: readonly string[]): ImporterOptions {
  const valueOf = (option: string) =>
    args.find((arg) => arg.startsWith(option))?.slice(option.length);
  const dateOf = (option: string) => {
    const value = valueOf(option);
    if (value === undefined) return null;
    const date = CalendarDate.create(value);
    if (date.isErr()) throw invalid(`Invalid ${option}${value}`);
    return date.value;
  };

  const unknown = args.filter(
    (arg) => !OPTIONS.some((option) => arg.startsWith(option)),
  );
  if (unknown.length > 0) throw invalid(unknown.join(' '));

  const index = Object.values(EPublishedIndex).find(
    (known) => known === valueOf(INDEX_OPTION),
  );
  if (!index) throw invalid('Invalid or missing --index');

  const startDate = dateOf(START_DATE_OPTION);
  const endDate = dateOf(END_DATE_OPTION);
  if (startDate && endDate?.isBefore(startDate)) {
    throw invalid('--end-date is before --start-date');
  }
  return { index, startDate, endDate };
}

function invalid(reason: string): Error {
  return new Error(`${reason}\n\n${USAGE}`);
}
