import {
  Curve,
  EEconomicIndex,
  IndexValue,
} from '@investflow/investment-simulator-domain';
import {
  CalendarDate,
  DomainEventRecorder,
  EAppErrorCode,
  UtcInstant,
} from '@investflow/shared-domain';
import {
  PrismaService,
  RepositoryFindError,
} from '@investflow/shared-infrastructure';
import { EconomicIndex as DbIndex, Prisma } from '@prisma/client';
import { CurveRecord } from '../curve.mapper';
import { PrismaCurveRepository } from '../prisma-curve.repository';

const ID = 'b51b8f16-2b90-4d24-a2f9-5923eb77c16c';
const AT = UtcInstant.ofIso('2026-10-11T12:00:00Z');

function fixture() {
  const history = {
    findUniqueOrThrow: vi.fn(),
    updateMany: vi.fn().mockResolvedValue({ count: 1 }),
  };
  const interval = { deleteMany: vi.fn(), createMany: vi.fn() };
  const events = { record: vi.fn() };
  return {
    history,
    interval,
    events,
    repository: new PrismaCurveRepository(
      {
        client: {
          indexHistory: history,
          indexHistoryInterval: interval,
        },
      } as unknown as PrismaService,
      events as unknown as DomainEventRecorder,
    ),
  };
}

function record(value = '0.12'): CurveRecord {
  return {
    id: ID,
    index: DbIndex.SELIC,
    revision: 3,
    createdAt: new Date('2026-10-01T12:00:00Z'),
    updatedAt: new Date('2026-10-01T12:00:00Z'),
    intervals: [
      {
        historyId: ID,
        startDate: new Date('2026-10-01T00:00:00Z'),
        endDate: new Date('2026-10-30T00:00:00Z'),
        value: new Prisma.Decimal(value),
      },
    ],
  };
}

async function loaded(test: ReturnType<typeof fixture>) {
  test.history.findUniqueOrThrow.mockResolvedValue(record());
  return (await test.repository.findById(ID)).value;
}

function publish(curve: Curve, value: string) {
  const applied = curve.applyPublishedValues(
    [
      {
        referenceDate: CalendarDate.of('2026-11-03'),
        value: IndexValue.of(value),
      },
    ],
    AT,
  );
  if (applied.isErr()) throw applied.error;
}

describe('PrismaCurveRepository', () => {
  it('loads the values of an index with all decimal digits', async () => {
    const test = fixture();
    test.history.findUniqueOrThrow.mockResolvedValue(
      record('0.123456789012345678901234567891'),
    );

    const curve = (await test.repository.findByIndex(EEconomicIndex.SELIC))
      .value;

    expect(test.history.findUniqueOrThrow).toHaveBeenCalledWith(
      expect.objectContaining({ where: { index: 'SELIC' } }),
    );
    expect(curve.index).toBe(EEconomicIndex.SELIC);
    expect(curve.revision).toBe(3);
    expect(curve.lastInterval.value.value.toString()).toBe(
      '0.123456789012345678901234567891',
    );
  });

  it('wraps read failures, such as a missing history', async () => {
    const test = fixture();
    test.history.findUniqueOrThrow.mockRejectedValue(new Error('read'));

    expect((await test.repository.findById(ID)).error).toBeInstanceOf(
      RepositoryFindError,
    );
  });

  it('updates from the revision it read and replaces the intervals', async () => {
    const test = fixture();
    const curve = await loaded(test);
    publish(curve, '0.11');

    expect((await test.repository.save(curve)).isOk()).toBe(true);

    expect(test.history.updateMany).toHaveBeenCalledWith({
      where: { id: ID, revision: 3 },
      data: { revision: 4 },
    });
    expect(test.interval.deleteMany).toHaveBeenCalledWith({
      where: { historyId: ID },
    });
    expect(test.interval.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({ historyId: ID, value: '0.12' }),
        expect.objectContaining({ historyId: ID, value: '0.11' }),
      ],
    });
  });

  it('writes nothing when nothing changed', async () => {
    const test = fixture();
    const curve = await loaded(test);

    expect((await test.repository.save(curve)).isOk()).toBe(true);

    expect(test.history.updateMany).not.toHaveBeenCalled();
    expect(test.interval.createMany).not.toHaveBeenCalled();
  });

  it('refuses one it did not read', async () => {
    const curve = await loaded(fixture());
    publish(curve, '0.11');
    const test = fixture();

    expect((await test.repository.save(curve)).isErr()).toBe(true);

    expect(test.history.updateMany).not.toHaveBeenCalled();
  });

  it('reports a conflict when another writer changed the revision', async () => {
    const test = fixture();
    const curve = await loaded(test);
    test.history.updateMany.mockResolvedValue({ count: 0 });
    publish(curve, '0.11');

    const result = await test.repository.save(curve);

    expect(result.error.code).toBe(EAppErrorCode.CURVE_REVISION_CONFLICT);
    expect(result.error.kind).toBe('conflict');
    expect(test.interval.deleteMany).not.toHaveBeenCalled();
    expect(test.events.record).not.toHaveBeenCalled();
  });

  it.each(['0.1234567890123456789012345678901', '1e35'])(
    'rejects unrepresentable value %s before writing',
    async (value) => {
      const test = fixture();
      const curve = await loaded(test);
      publish(curve, value);

      const result = await test.repository.save(curve);

      expect(result.error.code).toBe(
        EAppErrorCode.INDEX_VALUE_NOT_REPRESENTABLE,
      );
      expect(result.error.kind).toBe('validation');
      expect(test.history.updateMany).not.toHaveBeenCalled();
    },
  );
});
