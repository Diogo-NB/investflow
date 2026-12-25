import { RemunerationCodec } from '@investflow/investment-simulator-application';
import {
  EOfferScope,
  ETitleType,
  Offer,
  TitleTerms,
  RedemptionTerms,
} from '@investflow/investment-simulator-domain';
import {
  CalendarDate,
  EAppErrorCode,
  UtcInstant,
} from '@investflow/shared-domain';
import { Clock } from '@investflow/shared-application';
import {
  PrismaService,
  TransactionalDomainEventRecorder,
  UnitOfWork,
} from '@investflow/shared-infrastructure';
import { GetOfferQueryHandler } from '../../queries/get-offer.query-handler';
import { ListOffersQueryHandler } from '../../queries/list-offers.query-handler';
import { PrismaOfferRepository } from '../prisma-offer.repository';

const connectionString = process.env['INTEGRATION_TEST_DATABASE_URL'];
if (!connectionString) {
  throw new Error(
    'INTEGRATION_TEST_DATABASE_URL is not set; run pnpm check:integration',
  );
}

const AT = UtcInstant.ofIso('2026-10-11T12:00:00Z');

// Each save runs in its own unit of work, as a request would.
function inUnitOfWork<R extends { save(aggregate: never): Promise<unknown> }>(
  unitOfWork: UnitOfWork,
  repository: R,
): R {
  const save = repository.save.bind(repository);
  return Object.assign(repository, {
    save: (aggregate: never) => unitOfWork.run(() => save(aggregate)),
  });
}

describe('Offer PostgreSQL persistence', () => {
  let prisma: PrismaService;
  let unitOfWork: UnitOfWork;
  const clock: Clock = {
    now: () => AT,
    today: () => CalendarDate.of('2026-10-11'),
  };
  const events = new TransactionalDomainEventRecorder(clock);
  const offerIds: string[] = [];

  beforeAll(async () => {
    prisma = new PrismaService({ url: connectionString });
    unitOfWork = new UnitOfWork(prisma);
    await prisma.onModuleInit();
  });

  afterAll(async () => {
    try {
      // A base cannot be removed while an offer points at it.
      await prisma.client.offer.updateMany({
        where: { id: { in: offerIds } },
        data: { basedOnOfferId: null },
      });
      await prisma.client.offer.deleteMany({ where: { id: { in: offerIds } } });
      await prisma.client.outboxEvent.deleteMany({
        where: { aggregateId: { in: offerIds } },
      });
    } finally {
      await prisma.onApplicationShutdown();
    }
  });

  async function savedOffer() {
    const offer = Offer.create({
      ownerId: 'user-id',
      name: 'CDB 110% do CDI',
      terms: TitleTerms.create({
        titleType: ETitleType.CDB,
        issuerName: 'Banco Local',
        maturityDate: CalendarDate.of('2030-05-20'),
        redemptionTerms: RedemptionTerms.create('DAILY'),
        remunerationTerms: RemunerationCodec.decode({
          kind: 'CDI_PERCENTAGE',
          rate: '1.123456789012345678901234567891',
        }),
      }).value,
      occurredAt: AT,
    });
    offerIds.push(offer.id);
    const saved = await inUnitOfWork(
      unitOfWork,
      new PrismaOfferRepository(prisma, events),
    ).save(offer);
    expect(saved.isOk()).toBe(true);
    return offer;
  }

  it('round trips an offer with all decimal digits and its event', async () => {
    const offer = await savedOffer();

    const loaded = (
      await inUnitOfWork(
        unitOfWork,
        new PrismaOfferRepository(prisma, events),
      ).findById(offer.id)
    ).value;

    expect(loaded.name).toBe('CDB 110% do CDI');
    expect(loaded.revision).toBe(1);
    expect(RemunerationCodec.encode(loaded.remunerationTerms).rate).toBe(
      '1.123456789012345678901234567891',
    );
    expect(
      await prisma.client.outboxEvent.count({
        where: { aggregateId: offer.id },
      }),
    ).toBe(1);
  });

  it('refuses a concurrent edit of the same revision', async () => {
    const offer = await savedOffer();
    const first = inUnitOfWork(
      unitOfWork,
      new PrismaOfferRepository(prisma, events),
    );
    const second = inUnitOfWork(
      unitOfWork,
      new PrismaOfferRepository(prisma, events),
    );
    const mine = (await first.findById(offer.id)).value;
    const theirs = (await second.findById(offer.id)).value;

    mine.edit({
      actorId: mine.ownerId,
      terms: { maturityDate: CalendarDate.of('2031-01-02') },
      occurredAt: AT,
    });
    theirs.edit({
      actorId: theirs.ownerId,
      name: 'Concorrente',
      occurredAt: AT,
    });

    expect((await first.save(mine)).isOk()).toBe(true);
    const conflict = await second.save(theirs);
    expect(conflict.error.code).toBe(EAppErrorCode.OFFER_REVISION_CONFLICT);

    const stored = (
      await inUnitOfWork(
        unitOfWork,
        new PrismaOfferRepository(prisma, events),
      ).findById(offer.id)
    ).value;
    expect(stored.revision).toBe(2);
    expect(stored.termsRevision).toBe(2);
    expect(stored.name).toBe('CDB 110% do CDI');
    expect(stored.maturityDate.toIsoString()).toBe('2031-01-02');
  });

  it('hides a deleted offer from lookups', async () => {
    const offer = await savedOffer();
    const offers = inUnitOfWork(
      unitOfWork,
      new PrismaOfferRepository(prisma, events),
    );

    const loaded = (await offers.findById(offer.id)).value;
    expect(
      (
        await offers.save(
          loaded.delete({ actorId: loaded.ownerId, occurredAt: AT }).value,
        )
      ).isOk(),
    ).toBe(true);

    expect((await offers.findById(offer.id)).error.code).toBe(
      EAppErrorCode.OFFER_NOT_FOUND,
    );
  });

  it("round trips a simulation's own terms with their base, then moves them to the catalog", async () => {
    const base = await savedOffer();
    const own = Offer.createSimulationScoped({
      ownerId: 'user-id',
      basedOnOfferId: base.id,
      terms: TitleTerms.create({
        titleType: ETitleType.CDB,
        maturityDate: CalendarDate.of('2030-05-20'),
        redemptionTerms: RedemptionTerms.create('DAILY'),
        remunerationTerms: RemunerationCodec.decode({
          kind: 'CDI_PERCENTAGE',
          rate: '1.2',
        }),
        issuerName: null,
      }).value,
      occurredAt: AT,
    });
    offerIds.push(own.id);
    const offers = inUnitOfWork(
      unitOfWork,
      new PrismaOfferRepository(prisma, events),
    );
    expect((await offers.save(own)).isOk()).toBe(true);

    const loaded = (await offers.findById(own.id)).value;
    expect(loaded.scope).toBe(EOfferScope.SIMULATION);
    expect(loaded.basedOnOfferId).toBe(base.id);

    expect(
      (
        await offers.save(
          loaded.moveToCatalog({ actorId: loaded.ownerId, occurredAt: AT })
            .value,
        )
      ).isOk(),
    ).toBe(true);
    const moved = (await offers.findById(own.id)).value;
    expect(moved.scope).toBe(EOfferScope.CATALOG);
    expect(moved.basedOnOfferId).toBeNull();
    expect(moved.revision).toBe(2);
  });

  it("keeps a simulation's own terms out of Ofertas", async () => {
    const own = Offer.createSimulationScoped({
      ownerId: 'scope-viewer',
      basedOnOfferId: null,
      terms: TitleTerms.create({
        titleType: ETitleType.LCA,
        maturityDate: CalendarDate.of('2030-05-20'),
        redemptionTerms: RedemptionTerms.create('DAILY'),
        remunerationTerms: RemunerationCodec.decode({
          kind: 'PREFIXED',
          rate: '0.1',
        }),
        issuerName: null,
      }).value,
      occurredAt: AT,
    });
    offerIds.push(own.id);
    await inUnitOfWork(
      unitOfWork,
      new PrismaOfferRepository(prisma, events),
    ).save(own);

    const listed = await new ListOffersQueryHandler(prisma).execute({
      viewerId: 'scope-viewer',
      page: 1,
      pageSize: 100,
      origin: 'OWN',
    });
    expect(listed.value.items.map((item) => item.id)).not.toContain(own.id);
    const read = await new GetOfferQueryHandler(prisma).execute({
      viewerId: 'scope-viewer',
      offerId: own.id,
    });
    expect(read.error.code).toBe(EAppErrorCode.OFFER_NOT_FOUND);
  });
});
