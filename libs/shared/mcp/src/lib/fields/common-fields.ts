import { z } from 'zod';

// One wording for what every tool's input and answer share, so the assistant
// reads the same units everywhere.

export const calendarDate = z.iso.date().describe('YYYY-MM-DD');

export const fraction = z
  .string()
  .describe('Decimal fraction, never a percentage: "0.12" is 12%');

export const amount = z
  .string()
  .describe('BRL, as a plain decimal: "10000.00"');

// For calculated values: the API answers every digit it calculated, which the
// assistant would have to read and copy. Never for a value it may send back.
export const roundedAmount = z
  .string()
  .overwrite(decimalPlaces(2, 2))
  .describe('BRL, rounded to cents');
export const roundedFraction = z
  .string()
  .overwrite(decimalPlaces(0, 6))
  .describe('Decimal fraction, never a percentage: "0.12" is 12%');

// Intl reads numeric strings exactly, and rounds as the web app does.
function decimalPlaces(minimum: number, maximum: number) {
  const format = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: minimum,
    maximumFractionDigits: maximum,
    useGrouping: false,
    signDisplay: 'negative',
  });
  return (decimal: string) => format.format(decimal as `${number}`);
}

export const pageRequest = {
  page: z.int().min(1).default(1),
  pageSize: z
    .int()
    .min(1)
    .max(100)
    .default(20)
    .describe('total in the answer says how many match'),
};

export function pageOf<Item extends z.ZodType>(item: Item) {
  return z.object({
    items: z.array(item),
    total: z.int().describe('Every match, not only this page'),
    page: z.int(),
    pageSize: z.int(),
  });
}
