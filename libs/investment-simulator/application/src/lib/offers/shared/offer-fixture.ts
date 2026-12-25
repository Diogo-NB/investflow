// An in-memory repository shared by the offer use-case specs.
import {
  ETitleType,
  Offer,
  TitleTerms,
  RedemptionTerms,
} from '@investflow/investment-simulator-domain';
import { Clock } from '@investflow/shared-application';
import { CalendarDate, Result, UtcInstant } from '@investflow/shared-domain';
import { OfferNotFoundError } from '../offer-not-found.error';
import { OfferRepository } from '../offer.repository';
import { RemunerationCodec } from './remuneration-codec';

export const USER = 'user-1';
export const OTHER_USER = 'user-2';
export const NOW = UtcInstant.ofIso('2026-10-11T12:00:00Z');

// Specs pass vi.fn, which the library build cannot reference.
type Spy = <F extends (...args: never[]) => unknown>(implementation: F) => F;

export function offerFixture(spy: Spy) {
  const offers = new Map<string, Offer>();

  const offerRepository = {
    findById: spy(async (id: string) => {
      const offer = offers.get(id);
      return offer && !offer.deletedAt
        ? Result.ok(offer)
        : Result.err(new OfferNotFoundError(id));
    }),
    save: spy(async (offer: Offer) => {
      offers.set(offer.id, offer);
      offer.markPersisted();
      return Result.ok(undefined);
    }),
  } satisfies OfferRepository;

  const clock = { now: () => NOW } as unknown as Clock;

  // Stores an offer without recording the save.
  function given(ownerId: string | null): Offer {
    const offer = Offer.create({
      ownerId,
      name: 'CDB 110% do CDI',
      terms: TitleTerms.create({
        titleType: ETitleType.CDB,
        issuerName: 'Banco Local',
        maturityDate: CalendarDate.of('2028-12-29'),
        redemptionTerms: RedemptionTerms.create('DAILY'),
        remunerationTerms: RemunerationCodec.decode({
          kind: 'CDI_PERCENTAGE',
          rate: '1.10',
        }),
      }).value,
      occurredAt: NOW,
    }).markPersisted();
    offers.set(offer.id, offer);
    return offer;
  }

  // Stores a simulation's own terms without recording the save.
  function givenSimulationScoped(
    ownerId: string,
    basedOnOfferId: string | null,
  ): Offer {
    const offer = Offer.createSimulationScoped({
      ownerId,
      basedOnOfferId,
      terms: TitleTerms.create({
        titleType: ETitleType.CDB,
        maturityDate: CalendarDate.of('2028-12-29'),
        redemptionTerms: RedemptionTerms.create('DAILY'),
        remunerationTerms: RemunerationCodec.decode({
          kind: 'CDI_PERCENTAGE',
          rate: '1.15',
        }),
        issuerName: null,
      }).value,
      occurredAt: NOW,
    }).markPersisted();
    offers.set(offer.id, offer);
    return offer;
  }

  return { offers, offerRepository, clock, given, givenSimulationScoped };
}
