import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../persistence/prisma/prisma.service';
import { UnitOfWork } from '../../persistence/unit-of-work';
import { ON_EVENT_KEY } from './on-event.decorator';
import { ReceivedEvent } from './received-event';

type EventHandler = (payload: Record<string, unknown>) => Promise<void>;

@Injectable()
export class EventDispatcher {
  private readonly logger = new Logger(EventDispatcher.name);
  private readonly handlersByConsumer = new WeakMap<
    object,
    Map<string, EventHandler>
  >();

  constructor(
    private readonly unitOfWork: UnitOfWork,
    private readonly prisma: PrismaService,
  ) {}

  async dispatch(consumer: object, event: ReceivedEvent): Promise<void> {
    const handlers = this.handlersOf(consumer);
    const consumerName = consumer.constructor.name;

    await this.unitOfWork.run(async () => {
      // Skipping duplicates inside the transaction makes concurrent
      // deliveries of the same event wait for the first one to commit.
      const { count } = await this.prisma.client.processedEvent.createMany({
        data: [{ consumer: consumerName, eventId: event.eventId }],
        skipDuplicates: true,
      });
      if (count === 0) {
        this.logger.debug(
          `Duplicate ${event.eventType} eventId=${event.eventId} for ${consumerName}, skipping`,
        );
        return;
      }

      const handler = handlers.get(event.eventType);
      if (!handler) {
        // The event is acknowledged unhandled: the queue's pattern routes an
        // event the consumer does not handle.
        this.logger.error(
          `No @OnEvent('${event.eventType}') on ${consumerName}, dropping eventId=${event.eventId}`,
        );
        return;
      }

      await handler(event.payload);
    });
  }

  private handlersOf(consumer: object): Map<string, EventHandler> {
    const cached = this.handlersByConsumer.get(consumer);
    if (cached) return cached;

    const handlers = new Map<string, EventHandler>();
    for (const method of methodsOf(consumer)) {
      const eventType = Reflect.getMetadata(ON_EVENT_KEY, method) as unknown;
      if (typeof eventType !== 'string') continue;

      if (handlers.has(eventType)) {
        throw new Error(
          `Duplicate @OnEvent('${eventType}') on ${consumer.constructor.name}`,
        );
      }
      handlers.set(eventType, method.bind(consumer));
    }

    this.handlersByConsumer.set(consumer, handlers);
    return handlers;
  }
}

// Its class's methods and the ones it inherits, without those it overrides.
function methodsOf(consumer: object): Iterable<EventHandler> {
  const methods = new Map<string, EventHandler>();
  for (
    let prototype: object = Object.getPrototypeOf(consumer);
    prototype !== Object.prototype;
    prototype = Object.getPrototypeOf(prototype)
  ) {
    for (const [name, { value }] of Object.entries(
      Object.getOwnPropertyDescriptors(prototype),
    )) {
      if (typeof value === 'function' && !methods.has(name)) {
        methods.set(name, value);
      }
    }
  }
  return methods.values();
}
