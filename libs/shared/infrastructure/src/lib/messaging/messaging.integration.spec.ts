import { Injectable, INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import {
  CreateQueueCommand,
  DeleteQueueCommand,
  GetQueueAttributesCommand,
  SQSClient,
} from '@aws-sdk/client-sqs';
import {
  DeleteRuleCommand,
  EventBridgeClient,
  PutRuleCommand,
  PutTargetsCommand,
  RemoveTargetsCommand,
} from '@aws-sdk/client-eventbridge';
import { Clock } from '@investflow/shared-application';
import {
  AggregateRoot,
  DomainEvent,
  DomainEventRecorder,
  generateUuid,
  UtcInstant,
} from '@investflow/shared-domain';
import { ClockModule } from '../clocks/clock.module';
import { BaseRepository } from '../persistence/base.repository';
import { PrismaModule } from '../persistence/prisma/prisma.module';
import { PrismaService } from '../persistence/prisma/prisma.service';
import { UnitOfWork } from '../persistence/unit-of-work';
import { EventDispatcher } from './consumers/event-dispatcher.service';
import { OnEvent } from './consumers/on-event.decorator';
import { MessageBroker, OutboxMessage } from './outbox/message-broker.port';
import { outboxConfig, type OutboxConfig } from './outbox/outbox.config';
import { OutboxModule } from './outbox/outbox.module';
import { OutboxPollSchedule } from './outbox/outbox-poll-schedule';
import { OutboxPollerService } from './outbox/outbox-poller.service';
import { OutboxPublisher } from './outbox/outbox-publisher';
import { OutboxRetentionService } from './outbox/outbox-retention.service';
import { SqsConsumersModule } from './sqs/sqs-consumers.module';

// Also needs the local Floci container (`pnpm db:up`).
const connectionString = process.env['INTEGRATION_TEST_DATABASE_URL'];
if (!connectionString) {
  throw new Error(
    'INTEGRATION_TEST_DATABASE_URL is not set; run pnpm check:integration',
  );
}

const region = process.env['AWS_REGION'] ?? 'us-east-1';
const eventBusName = process.env['EVENT_BUS_NAME'] ?? 'investflow';
const runId = generateUuid().slice(0, 8);
const context = `test-${runId}`;
const ruleName = `messaging-test-${runId}`;
const queueName = `${ruleName}.fifo`;
const queueUrlConfigKey = 'MESSAGING_TEST_QUEUE_URL';

class TestAggregate extends AggregateRoot {
  static happen(): TestAggregate {
    const aggregate = new TestAggregate(generateUuid());
    const event: DomainEvent = {
      eventId: generateUuid(),
      occurredAt: UtcInstant.ofIso('2026-10-11T12:00:00Z'),
      eventType: 'TestHappened',
      version: 1,
      aggregateId: aggregate.id,
      aggregateType: 'TestAggregate',
      context,
    };
    return aggregate.apply(event);
  }
}

class TestRepository extends BaseRepository<TestAggregate> {
  protected async persistAggregate(): Promise<void> {
    return;
  }
}

@Injectable()
class TestConsumer {
  readonly handledEventIds: string[] = [];

  @OnEvent('TestHappened')
  async onTestHappened(payload: Record<string, unknown>): Promise<void> {
    this.handledEventIds.push(String(payload['eventId']));
  }
}

// Shares TestConsumer's queue.
@Injectable()
class SecondTestConsumer {
  readonly receivedEventIds: string[] = [];
  readonly handledEventIds: string[] = [];
  failuresLeft = 0;

  @OnEvent('TestHappened')
  async onTestHappened(payload: Record<string, unknown>): Promise<void> {
    const eventId = String(payload['eventId']);
    this.receivedEventIds.push(eventId);
    if (this.failuresLeft > 0) {
      this.failuresLeft -= 1;
      throw new Error('handler failed');
    }
    this.handledEventIds.push(eventId);
  }
}

async function eventually(assertion: () => Promise<void> | void) {
  const deadline = Date.now() + 15_000;
  for (;;) {
    try {
      await assertion();
      return;
    } catch (error) {
      if (Date.now() > deadline) throw error;
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }
}

const replacedEnvironment = new Map<string, string | undefined>();

function useEnvironment(variables: Record<string, string>): void {
  for (const [name, value] of Object.entries(variables)) {
    replacedEnvironment.set(name, process.env[name]);
    process.env[name] = value;
  }
}

function restoreEnvironment(): void {
  for (const [name, value] of replacedEnvironment) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  replacedEnvironment.clear();
}

describe('Messaging through EventBridge and SQS', () => {
  const sqs = new SQSClient({ region });
  const eventBridge = new EventBridgeClient({ region });
  let queueUrl: string;
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    const queue = await sqs.send(
      new CreateQueueCommand({
        QueueName: queueName,
        Attributes: {
          FifoQueue: 'true',
          ContentBasedDeduplication: 'true',
          VisibilityTimeout: '3',
        },
      }),
    );
    queueUrl = queue.QueueUrl ?? '';
    const attributes = await sqs.send(
      new GetQueueAttributesCommand({
        QueueUrl: queueUrl,
        AttributeNames: ['QueueArn'],
      }),
    );
    await eventBridge.send(
      new PutRuleCommand({
        Name: ruleName,
        EventBusName: eventBusName,
        EventPattern: JSON.stringify({ source: [`investflow.${context}`] }),
      }),
    );
    await eventBridge.send(
      new PutTargetsCommand({
        Rule: ruleName,
        EventBusName: eventBusName,
        Targets: [
          {
            Id: ruleName,
            Arn: attributes.Attributes?.['QueueArn'],
            SqsParameters: { MessageGroupId: '$.detail.aggregateId' },
          },
        ],
      }),
    );

    // Through process.env, where the modules' environment configs read it.
    useEnvironment({
      DATABASE_URL: connectionString,
      AWS_REGION: region,
      EVENT_BUS_NAME: eventBusName,
      [queueUrlConfigKey]: queueUrl,
    });
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
        PrismaModule,
        ClockModule,
        OutboxModule,
        SqsConsumersModule.register([
          { consumers: [TestConsumer, SecondTestConsumer], queueUrlConfigKey },
        ]),
      ],
      providers: [TestConsumer, SecondTestConsumer],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    restoreEnvironment();
    try {
      await prisma?.client.outboxEvent.deleteMany({ where: { context } });
      await prisma?.client.processedEvent.deleteMany({
        where: {
          consumer: { in: [TestConsumer.name, SecondTestConsumer.name] },
        },
      });
      await app?.close();
    } finally {
      await eventBridge.send(
        new RemoveTargetsCommand({
          Rule: ruleName,
          EventBusName: eventBusName,
          Ids: [ruleName],
        }),
      );
      await eventBridge.send(
        new DeleteRuleCommand({ Name: ruleName, EventBusName: eventBusName }),
      );
      await sqs.send(new DeleteQueueCommand({ QueueUrl: queueUrl }));
    }
  });

  it('publishes a domain event right after commit, delivers it once, and ignores its redelivery', async () => {
    const aggregate = TestAggregate.happen();
    const [event] = aggregate.getDomainEvents();
    const consumer = app.get(TestConsumer);
    const dispatch = vi.spyOn(
      app.get(EventDispatcher, { strict: false }),
      'dispatch',
    );

    const saved = await app
      .get(UnitOfWork)
      .run(() =>
        new TestRepository(prisma, app.get(DomainEventRecorder)).save(
          aggregate,
        ),
      );
    expect(saved.isOk()).toBe(true);

    await eventually(async () => {
      expect(consumer.handledEventIds).toEqual([event.eventId]);
      const processed = await prisma.client.processedEvent.findUnique({
        where: {
          consumer_eventId: {
            consumer: TestConsumer.name,
            eventId: event.eventId,
          },
        },
      });
      expect(processed).not.toBeNull();
    });
    const outboxRow = await prisma.client.outboxEvent.findUniqueOrThrow({
      where: { id: event.eventId },
    });
    // The relay published it: the poller leaves rows this fresh alone.
    expect(
      (outboxRow.publishedAt?.getTime() ?? Infinity) -
        outboxRow.createdAt.getTime(),
    ).toBeLessThan(1_000);

    await app.get(MessageBroker).publish(
      [
        {
          eventId: event.eventId,
          eventType: event.eventType,
          context,
          payload: JSON.stringify(outboxRow.payload),
        },
      ],
      new AbortController().signal,
    );

    await eventually(() => expect(dispatch).toHaveBeenCalledTimes(4));
    await Promise.all(dispatch.mock.results.map(({ value }) => value));
    dispatch.mockRestore();
    expect(consumer.handledEventIds).toEqual([event.eventId]);
    expect(app.get(SecondTestConsumer).handledEventIds).toEqual([
      event.eventId,
    ]);
  }, 30_000);

  it('commits the consumers that succeed and redelivers the message only to the one that failed', async () => {
    const aggregate = TestAggregate.happen();
    const [{ eventId }] = aggregate.getDomainEvents();
    const succeeding = app.get(TestConsumer);
    const failing = app.get(SecondTestConsumer);
    failing.failuresLeft = 1;
    const processedBy = async () => {
      const rows = await prisma.client.processedEvent.findMany({
        where: { eventId },
        orderBy: { consumer: 'asc' },
      });
      return rows.map(({ consumer }) => consumer);
    };
    const messagesInQueue = async () => {
      const { Attributes } = await sqs.send(
        new GetQueueAttributesCommand({
          QueueUrl: queueUrl,
          AttributeNames: [
            'ApproximateNumberOfMessages',
            'ApproximateNumberOfMessagesNotVisible',
          ],
        }),
      );
      return (
        Number(Attributes?.['ApproximateNumberOfMessages']) +
        Number(Attributes?.['ApproximateNumberOfMessagesNotVisible'])
      );
    };

    await app
      .get(UnitOfWork)
      .run(() =>
        new TestRepository(prisma, app.get(DomainEventRecorder)).save(
          aggregate,
        ),
      );

    await eventually(() => expect(failing.receivedEventIds).toContain(eventId));
    expect(await processedBy()).toEqual([TestConsumer.name]);
    expect(await messagesInQueue()).toBe(1);

    await eventually(async () => {
      expect(await processedBy()).toEqual([
        SecondTestConsumer.name,
        TestConsumer.name,
      ]);
      expect(await messagesInQueue()).toBe(0);
    });
    const countOf = (ids: readonly string[]) =>
      ids.filter((id) => id === eventId).length;
    expect(countOf(succeeding.handledEventIds)).toBe(1);
    expect(countOf(failing.receivedEventIds)).toBe(2);
    expect(countOf(failing.handledEventIds)).toBe(1);
  }, 30_000);

  it('publishes each stranded row once across concurrent pollers and leaves fresh rows to the relay', async () => {
    await app.get(OutboxPollerService).onModuleDestroy();
    const clock = app.get(Clock, { strict: false });
    const publishedIds: string[] = [];
    const broker = {
      publish: async (messages: readonly OutboxMessage[]) => {
        await new Promise((resolve) => setTimeout(resolve, 50));
        publishedIds.push(...messages.map((message) => message.eventId));
        return [];
      },
    } as unknown as MessageBroker;
    const pollers = [1, 2].map(() => {
      const schedule = new OutboxPollSchedule(
        clock,
        app.get<OutboxConfig>(outboxConfig.KEY),
      );
      return new OutboxPollerService(
        prisma,
        new OutboxPublisher(broker, schedule, clock),
        schedule,
        clock,
      );
    });
    const row = (id: string, createdAt: Date) => ({
      id,
      aggregateType: 'TestAggregate',
      aggregateId: generateUuid(),
      eventType: 'TestHappened',
      context,
      payload: { eventId: id },
      occurredAt: createdAt,
      createdAt,
    });
    const ids = Array.from({ length: 150 }, () => generateUuid());
    const freshIds = Array.from({ length: 5 }, () => generateUuid());
    await prisma.client.outboxEvent.createMany({
      data: [
        ...ids.map((id) => row(id, new Date(Date.now() - 60_000))),
        ...freshIds.map((id) => row(id, new Date())),
      ],
    });

    for (;;) {
      const claimed = await Promise.all(
        pollers.map((poller) => poller.drainOnce()),
      );
      if (claimed.every((count) => count === 0)) break;
    }

    expect(publishedIds.filter((id) => ids.includes(id)).sort()).toEqual(
      [...ids].sort(),
    );
    expect(publishedIds.filter((id) => freshIds.includes(id))).toEqual([]);
    const unpublished = await prisma.client.outboxEvent.findMany({
      where: { id: { in: [...ids, ...freshIds] }, publishedAt: null },
      select: { id: true },
    });
    expect(unpublished.map(({ id }) => id).sort()).toEqual(
      [...freshIds].sort(),
    );
  }, 30_000);

  it('deletes rows published over 7 days ago across concurrent instances and keeps the rest', async () => {
    const clock = app.get(Clock, { strict: false });
    const instances = [1, 2].map(
      () =>
        new OutboxRetentionService(
          prisma,
          clock,
          app.get<OutboxConfig>(outboxConfig.KEY),
        ),
    );
    const daysAgo = (days: number) =>
      new Date(Date.now() - days * 24 * 60 * 60_000);
    const row = (id: string, createdAt: Date, publishedAt: Date | null) => ({
      id,
      aggregateType: 'TestAggregate',
      aggregateId: generateUuid(),
      eventType: 'TestHappened',
      context,
      payload: { eventId: id },
      occurredAt: createdAt,
      createdAt,
      publishedAt,
    });
    const expiredIds = Array.from({ length: 2_500 }, () => generateUuid());
    const recentId = generateUuid();
    const unpublishedId = generateUuid();
    await prisma.client.outboxEvent.createMany({
      data: [
        ...expiredIds.map((id) => row(id, daysAgo(9), daysAgo(8))),
        row(recentId, daysAgo(6), daysAgo(6)),
        row(unpublishedId, daysAgo(9), null),
      ],
    });

    for (;;) {
      const deleted = await Promise.all(
        instances.map((instance) => instance.deleteExpiredOnce()),
      );
      if (deleted.every((count) => count === 0)) break;
    }

    const remaining = await prisma.client.outboxEvent.findMany({
      where: { id: { in: [...expiredIds, recentId, unpublishedId] } },
      select: { id: true },
    });
    expect(remaining.map(({ id }) => id).sort()).toEqual(
      [recentId, unpublishedId].sort(),
    );
  }, 30_000);
});
