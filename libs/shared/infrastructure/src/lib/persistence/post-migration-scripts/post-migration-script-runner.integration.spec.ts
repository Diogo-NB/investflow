import type { INestApplicationContext } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import {
  DomainEventRecorder,
  EAppErrorCode,
  generateUuid,
  Result,
  UtcInstant,
} from '@investflow/shared-domain';
import { databaseConfig } from '../prisma/database.config';
import { PrismaModule } from '../prisma/prisma.module';
import { PrismaService } from '../prisma/prisma.service';
import { RepositoryFindError } from '../repository.error';
import {
  PostMigrationScript,
  PostMigrationScriptRunner,
} from './post-migration-script-runner';

const connectionString = process.env['INTEGRATION_TEST_DATABASE_URL'];
if (!connectionString) {
  throw new Error(
    'INTEGRATION_TEST_DATABASE_URL is not set; run pnpm check:integration',
  );
}

const AT = UtcInstant.ofIso('2026-12-24T12:00:00Z');

describe('PostMigrationScriptRunner on PostgreSQL', () => {
  let app: TestingModule;
  let prisma: PrismaService;
  let runner: PostMigrationScriptRunner;
  let aggregateId: string;

  function recordEvent(context: INestApplicationContext): void {
    context.get(DomainEventRecorder).record({
      eventId: generateUuid(),
      occurredAt: AT,
      eventType: 'PostMigrationScriptTested',
      version: 1,
      aggregateId,
      aggregateType: 'PostMigrationScriptTest',
      context: 'test',
    });
  }

  function script(run: PostMigrationScript['run']): PostMigrationScript {
    return new PostMigrationScript({
      createdAt: '20261224120000',
      name: `Test ${aggregateId}`,
      run,
    });
  }

  function scriptId(): string {
    return `20261224120000-test-${aggregateId}`;
  }

  async function committed(): Promise<{ records: number; events: number }> {
    return {
      records: await prisma.client.postMigrationScriptRun.count({
        where: { id: scriptId() },
      }),
      events: await prisma.client.outboxEvent.count({ where: { aggregateId } }),
    };
  }

  beforeAll(async () => {
    app = await Test.createTestingModule({ imports: [PrismaModule] })
      .overrideProvider(databaseConfig.KEY)
      .useValue({ url: connectionString })
      .compile();
    await app.init();
    prisma = app.get(PrismaService);
    runner = new PostMigrationScriptRunner(app);
  });

  beforeEach(() => {
    aggregateId = generateUuid();
  });

  afterEach(async () => {
    await prisma.client.postMigrationScriptRun.deleteMany({
      where: { id: scriptId() },
    });
    await prisma.client.outboxEvent.deleteMany({ where: { aggregateId } });
  });

  afterAll(() => app.close());

  it('runs a script once and commits its record with its events', async () => {
    const once = script(async (context) => {
      recordEvent(context);
      return Result.ok(undefined);
    });

    expect(await runner.runOnce(once)).toBe(true);
    expect(await runner.runOnce(once)).toBe(false);
    expect(await committed()).toEqual({ records: 1, events: 1 });
  });

  it('records when the script started and finished, and its output', async () => {
    const before = new Date();
    await runner.runOnce(
      script(async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
        return Result.ok({ simulationsRequested: 42 });
      }),
    );

    const run = await prisma.client.postMigrationScriptRun.findUniqueOrThrow({
      where: { id: scriptId() },
    });
    expect(run).toMatchObject({
      name: `Test ${aggregateId}`,
      output: { simulationsRequested: 42 },
    });
    expect(run.startedAt.getTime()).toBeGreaterThanOrEqual(before.getTime());
    expect(run.finishedAt?.getTime()).toBeGreaterThan(run.startedAt.getTime());
  });

  it('commits nothing when the script returns an error, and runs it again', async () => {
    const error = new RepositoryFindError('Simulation', aggregateId, 'down');
    const failing = script(async (context) => {
      recordEvent(context);
      return Result.err(error);
    });

    await expect(runner.runOnce(failing)).rejects.toMatchObject({
      message: `Post-migration script ${scriptId()} failed`,
      cause: { code: EAppErrorCode.REPOSITORY_FIND_FAILED },
    });
    expect(await committed()).toEqual({ records: 0, events: 0 });
    expect(await runner.runOnce(script(async () => Result.ok(undefined)))).toBe(
      true,
    );
  });

  it('commits nothing when the script throws', async () => {
    const throwing = script(async (context) => {
      recordEvent(context);
      throw new Error('broken');
    });

    await expect(runner.runOnce(throwing)).rejects.toThrow(scriptId());
    expect(await committed()).toEqual({ records: 0, events: 0 });
  });

  it('runs a script once when two deploys overlap', async () => {
    let started = 0;
    let finishFirst: () => void = () => undefined;
    const release = new Promise<void>((resolve) => (finishFirst = resolve));
    const slow = script(async (context) => {
      started++;
      recordEvent(context);
      await release;
      return Result.ok(undefined);
    });

    const runs = [runner.runOnce(slow), runner.runOnce(slow)];
    // The second is waiting for the first one's record when it is released.
    await vi.waitFor(async () => {
      const waiting = await prisma.client.$queryRaw<unknown[]>`
        SELECT 1 FROM pg_stat_activity
        WHERE datname = current_database() AND wait_event_type = 'Lock'
          AND query LIKE '%post_migration_script_runs%'`;
      expect(waiting).toHaveLength(1);
    });
    finishFirst();

    expect((await Promise.all(runs)).sort()).toEqual([false, true]);
    expect(started).toBe(1);
    expect(await committed()).toEqual({ records: 1, events: 1 });
  });
});
