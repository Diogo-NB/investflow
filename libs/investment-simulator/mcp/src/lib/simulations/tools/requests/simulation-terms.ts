import { calendarDate } from '@investflow/shared-mcp';
import { z } from 'zod';
import {
  redemptionTerms,
  remunerationTerms,
  titleType,
} from '../../../offers/api/offer.schema';

// A union, so the assistant cannot send both an offer and other terms.
export const simulationTerms = z.discriminatedUnion('kind', [
  z
    .strictObject({
      kind: z.literal('OFFER'),
      offerId: z.uuid().describe('From list_offers or create_offer'),
    })
    .describe('Follows an offer, and is recalculated when the offer changes'),
  z
    .strictObject({
      kind: z.literal('OWN'),
      basedOnOfferId: z
        .uuid()
        .optional()
        .describe(
          'The offer from list_offers these terms change. Omit it for terms the user gave ' +
            'without an offer',
        ),
      titleType,
      issuerName: z
        .string()
        .max(100)
        .optional()
        .describe(
          'The issuing bank; with basedOnOfferId, the one of that offer. Ignored for ' +
            'TREASURY_BOND',
        ),
      maturityDate: calendarDate,
      redemptionTerms: redemptionTerms.strict(),
      remunerationTerms: remunerationTerms.strict(),
    })
    .describe(
      'Terms only this simulation uses, never listed with the offers. Do not guess the rate ' +
        'or the maturity: ask the user',
    ),
]);

export type SimulationTerms = z.output<typeof simulationTerms>;

export function toSimulationTermsInput(terms: SimulationTerms) {
  if (terms.kind === 'OFFER') return { offerId: terms.offerId };
  const {
    basedOnOfferId,
    titleType,
    issuerName,
    maturityDate,
    redemptionTerms,
    remunerationTerms,
  } = terms;
  return {
    basedOnOfferId,
    ownTerms: {
      titleType,
      issuerName,
      maturityDate,
      redemptionTerms,
      remunerationTerms,
    },
  };
}
