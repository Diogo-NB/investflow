import { calendarDate } from '@investflow/shared-mcp';
import { z } from 'zod';
import {
  redemptionTerms,
  remunerationTerms,
  titleType,
} from '../../../offers/api/offer.schema';

const offerTerms = z
  .strictObject({
    kind: z.literal('OFFER'),
    offerId: z.uuid().describe('From list_offers or create_offer'),
  })
  .describe('Follows an offer, and is recalculated when the offer changes');

const issuerName = z.string().max(100);

const ownTerms = z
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
    issuerName: issuerName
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
  );

// Unions, so the assistant cannot send both an offer and other terms.
export const newSimulationTerms = z.discriminatedUnion('kind', [
  offerTerms,
  ownTerms,
]);

// An edit replaces the terms, so leaving one of these out would clear it.
export const editedSimulationTerms = z.discriminatedUnion('kind', [
  offerTerms,
  ownTerms
    .extend({
      basedOnOfferId: z
        .uuid()
        .nullable()
        .describe(
          'Read with get_simulation: basedOnOffer.id, also when that offer was deleted, or ' +
            'offer.id when the simulation follows an offer until now. Null only when both ' +
            'are null',
        ),
      issuerName: issuerName
        .nullable()
        .describe(
          'terms.issuerName, as read with get_simulation, also when it is null, unless the ' +
            'user changes it',
        ),
    })
    .describe(ownTerms.description ?? ''),
]);

export type SimulationTerms = z.output<
  typeof newSimulationTerms | typeof editedSimulationTerms
>;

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
