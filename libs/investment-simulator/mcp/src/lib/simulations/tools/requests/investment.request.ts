import { amount, calendarDate, ToolRequest } from '@investflow/shared-mcp';
import { z } from 'zod';

const indexValues = z
  .discriminatedUnion('kind', [
    z
      .strictObject({ kind: z.literal('MARKET') })
      .describe(
        'Published values, then what the market expects. Use it unless the user says what ' +
          'they expect of the index',
      ),
    z
      .strictObject({
        kind: z.literal('FORECAST'),
        forecastId: z
          .uuid()
          .describe(
            'From list_index_forecasts or create_index_forecast, of the index the ' +
              'offer pays',
          ),
      })
      .describe(
        'Published values, then what the user expects, as in "and if the CDI falls to 9%?": ' +
          'create the forecast first',
      ),
  ])
  .nullable()
  .describe(
    'Where the values of the CDI, the Selic, or the IPCA come from. Null only for PREFIXED',
  );

export class InvestmentRequest extends ToolRequest({
  principal: amount,
  investmentDate: calendarDate.describe(
    'YYYY-MM-DD; a Brazilian business day before the maturity. For TREASURY_BOND, the day ' +
      'the purchase settles',
  ),
  // Required even when null: the API goes back to the market when it is left out.
  indexValues,
}) {}

/** The API's investment: without a forecast, an offer that pays an index follows the market. */
export function toInvestmentInput({
  indexValues,
  ...investment
}: InvestmentRequest) {
  return {
    ...investment,
    forecastId:
      indexValues?.kind === 'FORECAST' ? indexValues.forecastId : null,
  };
}
