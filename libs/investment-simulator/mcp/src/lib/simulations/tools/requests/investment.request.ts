import { amount, calendarDate, ToolRequest } from '@investflow/shared-mcp';
import { z } from 'zod';

// A union, so the assistant cannot send both a forecast and a curve.
const indexValues = z
  .discriminatedUnion('kind', [
    z
      .object({ kind: z.literal('MARKET') })
      .describe(
        'Published values, then what the market expects. Use it unless the user says what ' +
          'they expect of the index',
      ),
    z
      .object({
        kind: z.literal('USER_FORECAST'),
        userForecastId: z
          .uuid()
          .describe(
            'From list_user_index_forecasts or create_user_index_forecast, of the index the ' +
              'offer pays',
          ),
      })
      .describe(
        'Published values, then what the user expects, as in "and if the CDI falls to 9%?": ' +
          'create the forecast first',
      ),
    z
      .object({
        kind: z.literal('CURVE'),
        curveId: z.uuid().describe('From list_curves or create_curve'),
      })
      .describe(
        'Only for a curve the user already has and names, or for an investment older than ' +
          'the published values',
      ),
  ])
  .nullable()
  .describe(
    'Where the values of the CDI, the Selic, or the IPCA come from. Null only for PREFIXED',
  );

type IndexValues = z.output<typeof indexValues>;

export class InvestmentRequest extends ToolRequest({
  principal: amount,
  investmentDate: calendarDate.describe(
    'YYYY-MM-DD; a Brazilian business day before the maturity. For TREASURY_BOND, the day ' +
      'the purchase settles',
  ),
  // Required even when null: the API goes back to the market when it is left out.
  indexValues,
}) {}

/** The API's investment: with neither id, an offer that pays an index follows the market. */
export function toInvestmentInput({
  indexValues,
  ...investment
}: InvestmentRequest) {
  return { ...investment, ...indexValueIds(indexValues) };
}

function indexValueIds(chosen: IndexValues) {
  return {
    curveId: chosen?.kind === 'CURVE' ? chosen.curveId : null,
    userForecastId:
      chosen?.kind === 'USER_FORECAST' ? chosen.userForecastId : null,
  };
}
