import {
  CalendarDate,
  EAppErrorCode,
  UtcInstant,
} from '@investflow/shared-domain';
import { EEconomicIndex } from '../index-histories/economic-index.enum';
import { Offer } from './offer.aggregate';
import { EOfferScope } from './offer-scope.enum';
import {
  OfferCreated,
  OfferDeleted,
  OfferDetailsChanged,
  OfferMovedToCatalog,
  OfferTermsChanged,
} from './offer.events';
import { RedemptionTerms } from './terms/redemption/redemption-terms.vo';
import {
  fixedRate,
  indexPlus,
  percentageOf,
} from './terms/remuneration/test/remuneration-fixture';
import { TitleTerms, type TitleTermsProps } from './title-terms.vo';
import { ETitleType } from './title-type.enum';

const AT = UtcInstant.ofIso('2026-10-04T12:00:00Z');
const LATER = UtcInstant.ofIso('2026-10-05T12:00:00Z');
const MATURITY = CalendarDate.of('2030-01-02');

type OfferFixture = TitleTermsProps & {
  ownerId: string | null;
  name: string | null;
};

function props(overrides: Partial<OfferFixture> = {}): OfferFixture {
  return {
    titleType: ETitleType.CDB,
    ownerId: 'user-1',
    name: ' CDB 110% do CDI ',
    issuerName: ' Banco Local ',
    maturityDate: MATURITY,
    redemptionTerms: RedemptionTerms.create('DAILY'),
    remunerationTerms: percentageOf(EEconomicIndex.CDI, '1.10'),
    ...overrides,
  };
}

function create(overrides: Partial<OfferFixture> = {}) {
  const { ownerId, name, ...terms } = props(overrides);
  return Offer.create({
    ownerId,
    name,
    terms: TitleTerms.create(terms).value,
    occurredAt: AT,
  });
}

function restore(offer: Offer): Offer {
  return Offer.reconstitute({
    id: offer.id,
    ownerId: offer.ownerId,
    name: offer.name,
    terms: offer.terms,
    revision: offer.revision,
    termsRevision: offer.termsRevision,
    scope: offer.scope,
    basedOnOfferId: offer.basedOnOfferId,
    deletedAt: offer.deletedAt,
  });
}

const treasuryBond = (overrides: Partial<OfferFixture> = {}) =>
  TitleTerms.create(
    props({
      titleType: ETitleType.TREASURY_BOND,
      name: null,
      issuerName: null,
      maturityDate: CalendarDate.of('2032-08-15'),
      remunerationTerms: indexPlus(EEconomicIndex.IPCA, '0.0743'),
      ...overrides,
    }),
  );

describe('TitleTerms of Tesouro Direto', () => {
  it('is always issued by the Tesouro Nacional', () => {
    const terms = treasuryBond({ issuerName: 'Banco Local' }).value;
    expect(terms.issuerName).toBe('Tesouro Nacional');
    expect(terms.with({ issuerName: null }).value.equals(terms)).toBe(true);
  });

  it.each([
    ['Tesouro Prefixado', fixedRate(), '2029-01-01'],
    ['Tesouro Selic', indexPlus(EEconomicIndex.SELIC, '0'), '2031-03-01'],
    ['Tesouro IPCA+', indexPlus(EEconomicIndex.IPCA), '2032-08-15'],
  ])('accepts a %s on the day it matures', (_, remunerationTerms, date) => {
    const maturityDate = CalendarDate.of(date);

    expect(treasuryBond({ remunerationTerms, maturityDate }).isOk()).toBe(true);
    expect(
      treasuryBond({ remunerationTerms, maturityDate: maturityDate.addDays(1) })
        .error.code,
    ).toBe(EAppErrorCode.TITLE_MATURITY_DAY_NOT_ALLOWED);
  });

  it.each([
    percentageOf(EEconomicIndex.CDI),
    percentageOf(EEconomicIndex.SELIC),
    indexPlus(EEconomicIndex.CDI),
  ])('refuses a remuneration no bond pays', (remunerationTerms) => {
    expect(treasuryBond({ remunerationTerms }).error.code).toBe(
      EAppErrorCode.TITLE_REMUNERATION_NOT_ALLOWED,
    );
  });

  it('refuses liquidity only at maturity', () => {
    expect(
      treasuryBond({ redemptionTerms: RedemptionTerms.create('AT_MATURITY') })
        .error.code,
    ).toBe(EAppErrorCode.TITLE_REDEMPTION_NOT_ALLOWED);
  });

  it('changes the bond and its maturity together', () => {
    const terms = treasuryBond().value;
    const remunerationTerms = indexPlus(EEconomicIndex.SELIC, '0.0007');

    expect(terms.with({ remunerationTerms }).error.code).toBe(
      EAppErrorCode.TITLE_MATURITY_DAY_NOT_ALLOWED,
    );
    expect(
      terms
        .with({
          remunerationTerms,
          maturityDate: CalendarDate.of('2031-03-01'),
        })
        .isOk(),
    ).toBe(true);
  });
});

describe('Offer', () => {
  it('creates distinct identities at revision 1, normalizes text and raises a creation event', () => {
    const first = create();
    const second = create({ name: '  ', issuerName: '  ' });

    expect(first.id).not.toBe(second.id);
    expect(first.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(first.name).toBe('CDB 110% do CDI');
    expect(first.issuerName).toBe('Banco Local');
    expect(second.name).toBeNull();
    expect(second.issuerName).toBeNull();
    expect(first.revision).toBe(1);
    expect(first.termsRevision).toBe(1);
    expect(first.deletedAt).toBeNull();

    const [event] = first.getDomainEvents();
    expect(event).toBeInstanceOf(OfferCreated);
    // Events are notifications: identifiers only, never the offer's terms.
    expect({ ...event }).toEqual({
      eventId: expect.any(String),
      eventType: 'OfferCreated',
      aggregateType: 'Offer',
      aggregateId: first.id,
      context: 'investment-simulator',
      version: 1,
      occurredAt: AT,
    });
  });

  it('reconstitutes persisted state without raising events', () => {
    const original = create();
    const offer = restore(original);

    expect(offer.id).toBe(original.id);
    expect(offer.titleType).toBe(ETitleType.CDB);
    expect(offer.remunerationTerms).toEqual(original.remunerationTerms);
    expect(offer.getDomainEvents()).toEqual([]);
  });

  it('decides visibility and ownership, with null as the system', () => {
    const own = create();
    const system = create({ ownerId: null });

    expect(own.isVisibleTo('user-1')).toBe(true);
    expect(own.isVisibleTo('user-2')).toBe(false);
    expect(own.isVisibleTo(null)).toBe(false);
    expect(system.isVisibleTo('user-2')).toBe(true);
  });

  it("duplicates into the actor's private copy with the same terms", () => {
    const source = create({ ownerId: null });
    const copy = source.duplicateFor({ ownerId: 'user-2', occurredAt: LATER });

    expect(copy.id).not.toBe(source.id);
    expect(copy.ownerId).toBe('user-2');
    expect(copy.titleType).toBe(source.titleType);
    expect(copy.name).toBe('CDB 110% do CDI (cópia)');
    expect(copy.issuerName).toBe(source.issuerName);
    expect(copy.maturityDate).toBe(source.maturityDate);
    expect(copy.redemptionTerms).toBe(source.redemptionTerms);
    expect(copy.remunerationTerms).toBe(source.remunerationTerms);
    expect(copy.revision).toBe(1);
    expect(copy.getDomainEvents()).toEqual([expect.any(OfferCreated)]);
  });

  it('duplicates an offer without a name into a copy without one', () => {
    const source = create({ name: null });

    expect(
      source.duplicateFor({ ownerId: 'user-2', occurredAt: LATER }).name,
    ).toBeNull();
  });

  it('refuses to edit or delete a system offer', () => {
    const offer = restore(create({ ownerId: null }));
    const change = { actorId: 'user-1', occurredAt: LATER };

    expect(offer.edit(change).error.code).toBe(EAppErrorCode.OFFER_READ_ONLY);
    expect(offer.delete(change).error.code).toBe(EAppErrorCode.OFFER_READ_ONLY);
    expect(offer.getDomainEvents()).toEqual([]);
  });

  it('refuses to change the title type', () => {
    const offer = restore(create());

    const edited = offer.edit({
      actorId: offer.ownerId,
      occurredAt: LATER,
      terms: { titleType: ETitleType.LCI },
    });
    expect(edited.error.code).toBe(EAppErrorCode.OFFER_TITLE_TYPE_CHANGE);
    expect(offer.getDomainEvents()).toEqual([]);
  });

  it('accepts the current revision and reports a conflict otherwise', () => {
    const offer = create();

    expect(offer.assertRevision(1).isOk()).toBe(true);
    const conflict = offer.assertRevision(2).error;
    expect(conflict.code).toBe(EAppErrorCode.OFFER_REVISION_CONFLICT);
    expect(conflict.kind).toBe('conflict');
  });

  it('edits supplied fields, increments both revisions once and raises both change events', () => {
    const offer = restore(create());
    const remuneration = fixedRate('0.12');

    offer.edit({
      actorId: offer.ownerId,
      occurredAt: LATER,
      name: 'Prefixado',
      terms: {
        issuerName: null,
        maturityDate: CalendarDate.of('2031-02-03'),
        redemptionTerms: RedemptionTerms.create('AT_MATURITY'),
        remunerationTerms: remuneration,
      },
    });

    expect(offer.revision).toBe(2);
    expect(offer.termsRevision).toBe(2);
    expect(offer.name).toBe('Prefixado');
    expect(offer.issuerName).toBeNull();
    expect(offer.maturityDate.toIsoString()).toBe('2031-02-03');
    expect(offer.redemptionTerms.kind).toBe('AT_MATURITY');
    expect(offer.remunerationTerms).toBe(remuneration);
    const events = offer.getDomainEvents();
    expect(events).toEqual([
      expect.any(OfferTermsChanged),
      expect.any(OfferDetailsChanged),
    ]);
    for (const event of events) {
      expect(event).toMatchObject({ aggregateId: offer.id, occurredAt: LATER });
    }
  });

  it.each([
    { name: 'Renomeada' },
    { name: null },
    { issuerName: 'Outro banco' },
    { redemptionTerms: RedemptionTerms.create('AT_MATURITY') },
  ])('keeps the terms revision for a details-only edit of %o', (edit) => {
    const offer = restore(create());

    const { name, ...terms } = { name: undefined, ...edit };
    offer.edit({ actorId: offer.ownerId, name, terms, occurredAt: LATER });

    expect(offer.revision).toBe(2);
    expect(offer.termsRevision).toBe(1);
    expect(offer.getDomainEvents()).toEqual([expect.any(OfferDetailsChanged)]);
  });

  it.each([
    { maturityDate: CalendarDate.of('2031-02-03') },
    {
      remunerationTerms: percentageOf(EEconomicIndex.CDI, '1.20'),
    },
  ])('raises the terms revision for a terms-only edit of %o', (edit) => {
    const offer = restore(create());

    const { name, ...terms } = { name: undefined, ...edit };
    offer.edit({ actorId: offer.ownerId, name, terms, occurredAt: LATER });

    expect(offer.revision).toBe(2);
    expect(offer.termsRevision).toBe(2);
    expect(offer.getDomainEvents()).toEqual([expect.any(OfferTermsChanged)]);
  });

  it.each([
    {},
    {
      name: ' CDB 110% do CDI ',
      issuerName: 'Banco Local',
      maturityDate: CalendarDate.of('2030-01-02'),
      redemptionTerms: RedemptionTerms.create('DAILY'),
      remunerationTerms: percentageOf(EEconomicIndex.CDI, '1.100'),
    },
  ])(
    'keeps the revision and raises nothing for an empty or identical edit',
    (edit) => {
      const offer = restore(create());

      const { name, ...terms } = { name: undefined, ...edit };
      offer.edit({ actorId: offer.ownerId, name, terms, occurredAt: LATER });

      expect(offer.revision).toBe(1);
      expect(offer.getDomainEvents()).toEqual([]);
    },
  );

  it('clears the name when edited to blank', () => {
    const offer = restore(create());

    offer.edit({ actorId: offer.ownerId, name: ' ', occurredAt: LATER });

    expect(offer.name).toBeNull();
    expect(offer.getDomainEvents()).toEqual([expect.any(OfferDetailsChanged)]);
  });

  it('gives all changes before a save one revision, and a new one after it', () => {
    const fresh = create();
    fresh.edit({ actorId: fresh.ownerId, name: 'Renomeada', occurredAt: AT });
    expect(fresh.revision).toBe(1);

    const offer = restore(fresh);
    offer.edit({ actorId: offer.ownerId, name: 'CDB curto', occurredAt: AT });
    offer.delete({ actorId: offer.ownerId, occurredAt: LATER });
    expect(offer.revision).toBe(2);

    offer
      .markPersisted()
      .edit({ actorId: offer.ownerId, name: 'CDB longo', occurredAt: LATER });
    expect(offer.revision).toBe(3);
  });

  it('gives all terms changes before a save one terms revision, and a new one after it', () => {
    const offer = restore(create());
    offer.edit({
      actorId: offer.ownerId,
      terms: { maturityDate: CalendarDate.of('2031-01-02') },
      occurredAt: AT,
    });
    offer.edit({
      actorId: offer.ownerId,
      terms: { maturityDate: CalendarDate.of('2032-01-02') },
      occurredAt: AT,
    });
    expect(offer.termsRevision).toBe(2);

    offer
      .markPersisted()
      .edit({
        actorId: offer.ownerId,
        terms: { maturityDate: CalendarDate.of('2033-01-02') },
        occurredAt: LATER,
      });
    expect(offer.termsRevision).toBe(3);
  });

  it('deletes once, incrementing the revision', () => {
    const offer = restore(create());

    expect(offer.delete({ actorId: offer.ownerId, occurredAt: AT }).value).toBe(
      offer,
    );
    offer.delete({ actorId: offer.ownerId, occurredAt: LATER });

    expect(offer.deletedAt).toBe(AT);
    expect(offer.revision).toBe(2);
    expect(offer.termsRevision).toBe(1);
    const events = offer.getDomainEvents();
    expect(events).toHaveLength(1);
    expect(events[0]).toBeInstanceOf(OfferDeleted);
    expect(events[0]).toMatchObject({ aggregateId: offer.id, occurredAt: AT });
  });

  describe('scope', () => {
    const simulationScoped = (basedOnOfferId: string | null = 'base-offer') =>
      Offer.createSimulationScoped({
        ownerId: 'user-1',
        terms: create().terms,
        basedOnOfferId,
        occurredAt: AT,
      });

    it('creates catalog offers without a base', () => {
      const offer = create();

      expect(offer.scope).toBe(EOfferScope.CATALOG);
      expect(offer.basedOnOfferId).toBeNull();
    });

    it("creates a simulation's own terms with their base and a creation event", () => {
      const offer = simulationScoped();

      expect(offer.scope).toBe(EOfferScope.SIMULATION);
      expect(offer.basedOnOfferId).toBe('base-offer');
      expect(offer.getDomainEvents()).toEqual([expect.any(OfferCreated)]);
      expect(simulationScoped(null).basedOnOfferId).toBeNull();
    });

    it('moves to the catalog once, clearing the base and raising an event', () => {
      const offer = restore(simulationScoped());

      expect(
        offer.moveToCatalog({ actorId: offer.ownerId, occurredAt: LATER })
          .value,
      ).toBe(offer);
      offer.moveToCatalog({ actorId: offer.ownerId, occurredAt: LATER });

      expect(offer.scope).toBe(EOfferScope.CATALOG);
      expect(offer.basedOnOfferId).toBeNull();
      expect(offer.revision).toBe(2);
      // Moving changes no term a calculation reads.
      expect(offer.termsRevision).toBe(1);
      const events = offer.getDomainEvents();
      expect(events).toHaveLength(1);
      expect(events[0]).toBeInstanceOf(OfferMovedToCatalog);
      expect(events[0]).toMatchObject({
        aggregateId: offer.id,
        occurredAt: LATER,
      });
    });

    it('leaves a catalog offer unchanged when moved to the catalog', () => {
      const offer = restore(create());

      offer.moveToCatalog({ actorId: offer.ownerId, occurredAt: LATER });

      expect(offer.revision).toBe(1);
      expect(offer.getDomainEvents()).toEqual([]);
    });

    it("duplicates a simulation's own terms as own terms with the same base", () => {
      const copy = simulationScoped().duplicateFor({
        ownerId: 'user-1',
        occurredAt: LATER,
      });

      expect(copy.scope).toBe(EOfferScope.SIMULATION);
      expect(copy.basedOnOfferId).toBe('base-offer');
    });

    it('duplicates catalog offers into the catalog', () => {
      const copy = create().duplicateFor({
        ownerId: 'user-1',
        occurredAt: LATER,
      });

      expect(copy.scope).toBe(EOfferScope.CATALOG);
      expect(copy.basedOnOfferId).toBeNull();
    });
  });
});
