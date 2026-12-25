import { pageRequest, ToolRequest } from '@investflow/shared-mcp';
import { z } from 'zod';
import { remunerationKind, titleType } from '../../../offers/api/offer.schema';
import { calculationStatus } from '../../api/simulation.schema';

export class ListSimulationsRequest extends ToolRequest({
  q: z
    .string()
    .max(100)
    .optional()
    .describe('Part of the offer or issuer name'),
  titleType: titleType.optional(),
  remunerationKind: remunerationKind.optional(),
  calculationStatus: calculationStatus.optional(),
  offerId: z
    .uuid()
    .optional()
    .describe('Only simulations of this offer, from list_offers'),
  curveId: z
    .uuid()
    .optional()
    .describe(
      'Only simulations using this curve, from list_curves. None use the one with the ' +
        'published values directly: send its marketForecast.id as forecastId instead',
    ),
  forecastId: z
    .uuid()
    .optional()
    .describe(
      "Only simulations on this forecast, the market's or the user's, from " +
        'list_index_forecasts',
    ),
  investmentPlanId: z
    .uuid()
    .optional()
    .describe('Only simulations of this plan, from list_investment_plans'),
  sort: z
    .enum(['netAnnualReturn'])
    .optional()
    .describe('Best net annual return first'),
  ...pageRequest,
}) {}
