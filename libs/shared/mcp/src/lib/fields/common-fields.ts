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

export const pageRequest = {
  page: z.int().min(1).default(1),
  pageSize: z.int().min(1).max(100).default(20),
};

export function pageOf<Item extends z.ZodType>(item: Item) {
  return z.object({
    items: z.array(item),
    total: z.int().describe('Every match, not only this page'),
    page: z.int(),
    pageSize: z.int(),
  });
}
