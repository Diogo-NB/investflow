import {
  calendarDate,
  InvestFlowApi,
  pageOf,
  roundedFraction,
} from '@investflow/shared-mcp';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

export const publishedIndex = z
  .enum(['CDI', 'SELIC', 'SELIC_TARGET', 'USD_PTAX_SELL', 'IPCA'])
  .describe(
    'SELIC is the effective rate (Selic Over); SELIC_TARGET is the target set by the ' +
      'Copom (Selic Meta), which people usually mean by "the Selic"; USD_PTAX_SELL is ' +
      'the closing PTAX sell rate of the US dollar; IPCA is the official inflation of ' +
      'each month',
  );

const unit = z
  .enum(['FRACTION_PER_YEAR', 'FRACTION_PER_MONTH', 'BRL_PER_USD'])
  .describe(
    'FRACTION_PER_YEAR: "0.1365" is 13.65% a year; FRACTION_PER_MONTH: "0.0036" is ' +
      '0.36% in the month; BRL_PER_USD: "5.6568" is R$ 5.6568 for one US dollar',
  );

const publishedValue = z.object({
  referenceDate: calendarDate,
  value: z.string().describe('Decimal, in the unit of the index'),
});

const changeFromPrevious = z.object({
  value: roundedFraction.describe(
    'Decimal fraction: "-0.0025" is a fall of 0.25 percentage points, or of 0.25%',
  ),
  unit: z.enum([
    'FRACTION_PER_YEAR',
    'FRACTION_PER_MONTH',
    'FRACTION_OF_PREVIOUS_VALUE',
  ]),
  previousReferenceDate: calendarDate,
});

export const latestIndexValues = z.object({
  items: z
    .array(
      publishedValue.extend({
        index: publishedIndex,
        unit,
        changeFromPrevious: changeFromPrevious.nullable(),
      }),
    )
    .describe('An index with nothing stored yet is absent'),
});

export const indexValuesPage = pageOf(publishedValue).extend({
  index: publishedIndex,
  unit,
  firstReferenceDate: calendarDate
    .nullable()
    .describe('No value is stored before this date'),
});

export interface IndexValuesPeriod {
  readonly index: z.infer<typeof publishedIndex>;
  readonly startDate: string;
  readonly endDate: string;
  readonly page: number;
  readonly pageSize: number;
}

@Injectable()
export class PublishedIndexValuesApi {
  constructor(private readonly api: InvestFlowApi) {}

  async getLatest() {
    return latestIndexValues.parse(
      await this.api.get('/market-data/published-index-values/latest'),
    );
  }

  async list({ index, startDate, endDate, page, pageSize }: IndexValuesPeriod) {
    return indexValuesPage.parse(
      await this.api.get('/market-data/published-index-values', {
        index,
        startDate,
        endDate,
        page,
        pageSize,
      }),
    );
  }
}
