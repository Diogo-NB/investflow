import { calendarDate, fraction, InvestFlowApi } from '@investflow/shared-mcp';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

export const latestIndexValues = z.object({
  items: z
    .array(
      z.object({
        index: z
          .enum(['CDI', 'SELIC', 'SELIC_TARGET'])
          .describe(
            'SELIC is the effective rate (Selic Over); SELIC_TARGET is the target set by ' +
              'the Copom (Selic Meta), which people usually mean by "the Selic"',
          ),
        referenceDate: calendarDate,
        value: fraction.describe(
          'Annual rate as a decimal fraction: "0.1365" is 13.65% a year',
        ),
      }),
    )
    .describe('An index with nothing stored yet is absent'),
});

@Injectable()
export class PublishedIndexValuesApi {
  constructor(private readonly api: InvestFlowApi) {}

  async getLatest() {
    return latestIndexValues.parse(
      await this.api.get('/market-data/published-index-values/latest'),
    );
  }
}
