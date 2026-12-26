import { RemunerationCodec } from '@investflow/investment-simulator-application';
import {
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
      await prisma.client.titleTerms.deleteMany({
        where: { offerId: { in: offerIds } },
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

  it('stores a distinct terms row when duplicating an offer', async () => {
    const original = await savedOffer();
    const copy = original.duplicateFor({ ownerId: 'user-id', occurredAt: AT });
    offerIds.push(copy.id);
    const offers = inUnitOfWork(
      unitOfWork,
      new PrismaOfferRepository(prisma, events),
    );
    expect((await offers.save(copy)).isOk()).toBe(true);

    const terms = await prisma.client.titleTerms.findMany({
      where: { offerId: { in: [original.id, copy.id] } },
      select: { holderId: true, offerId: true, simulationId: true },
    });
    expect(terms).toEqual(
      expect.arrayContaining([
        { holderId: original.id, offerId: original.id, simulationId: null },
        { holderId: copy.id, offerId: copy.id, simulationId: null },
      ]),
    );
  });
});
