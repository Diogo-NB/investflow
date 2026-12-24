import { Logger } from '@nestjs/common';
import {
  DeleteMessageCommand,
  Message,
  ReceiveMessageCommand,
  SQSClient,
} from '@aws-sdk/client-sqs';
import { EventDispatcher } from '../consumers/event-dispatcher.service';
import { ReceivedEvent } from '../consumers/received-event';

const RECEIVE_ERROR_BACKOFF_MS = 1_000;

export class SqsEventListener {
  private readonly logger: Logger;
  private readonly queueName: string;
  private abortController: AbortController | undefined;
  private loop: Promise<void> | undefined;

  constructor(
    private readonly sqsClient: SQSClient,
    private readonly queueUrl: string,
    private readonly consumers: readonly object[],
    private readonly dispatcher: EventDispatcher,
  ) {
    this.queueName = queueUrl.slice(queueUrl.lastIndexOf('/') + 1);
    this.logger = new Logger(`${SqsEventListener.name}:${this.queueName}`);
  }

  start(): void {
    this.logger.log(
      `Listening for ${this.consumers.map(({ constructor }) => constructor.name).join(', ')}`,
    );
    this.abortController = new AbortController();
    this.loop = this.receiveUntilStopped(this.abortController.signal);
  }

  async stop(): Promise<void> {
    this.abortController?.abort();
    await this.loop;
  }

  private async receiveUntilStopped(signal: AbortSignal): Promise<void> {
    while (!signal.aborted) {
      try {
        const response = await this.sqsClient.send(
          new ReceiveMessageCommand({
            QueueUrl: this.queueUrl,
            MaxNumberOfMessages: 10,
            WaitTimeSeconds: 20,
            MessageSystemAttributeNames: ['ApproximateReceiveCount'],
          }),
          { abortSignal: signal },
        );

        for (const message of response.Messages ?? []) {
          await this.process(message);
        }
      } catch (error) {
        if (signal.aborted) return;
        this.logger.error(`Failed to receive from ${this.queueName}`, error);
        await new Promise((resolve) =>
          setTimeout(resolve, RECEIVE_ERROR_BACKOFF_MS),
        );
      }
    }
  }

  // A message is deleted only after every consumer handled it or recognized it
  // as a duplicate. Anything else becomes visible again after the visibility
  // timeout, for the consumers that failed, and is dead-lettered once the
  // queue's receive limit is reached.
  async process(message: Message): Promise<void> {
    if (!message.ReceiptHandle) return;

    const receiveCount = message.Attributes?.ApproximateReceiveCount ?? '?';
    const event = this.parse(message.Body);
    if (!event) {
      this.logger.error(
        `Malformed message messageId=${message.MessageId} receive=${receiveCount}, not handled`,
      );
      return;
    }

    const described = `${event.eventType} eventId=${event.eventId} aggregateId=${String(event.payload['aggregateId'])} receive=${receiveCount}`;
    let failures = 0;
    for (const consumer of this.consumers) {
      const isHandled = await this.dispatch(consumer, event, described);
      if (!isHandled) failures += 1;
    }
    if (failures > 0) return;

    // Caught here so a failed delete skips neither the rest of the batch nor
    // reports as a receive failure.
    try {
      await this.sqsClient.send(
        new DeleteMessageCommand({
          QueueUrl: this.queueUrl,
          ReceiptHandle: message.ReceiptHandle,
        }),
      );
    } catch (error) {
      this.logger.warn(
        `Failed to delete handled ${described}; it will be redelivered and skipped as a duplicate`,
        error,
      );
    }
  }

  // Answers whether the consumer succeeded instead of throwing, so that one
  // failure does not keep the message from the others.
  private async dispatch(
    consumer: object,
    event: ReceivedEvent,
    described: string,
  ): Promise<boolean> {
    const consumerName = consumer.constructor.name;
    const startedAt = performance.now();
    try {
      await this.dispatcher.dispatch(consumer, event);
    } catch (error) {
      // A thrown handler asks for a retry; the dead-letter queue is final.
      this.logger.warn(
        `${consumerName} failed handling ${described}, the queue will retry it`,
        error,
      );
      return false;
    }
    this.logger.debug(
      `${consumerName} handled ${described} in ${Math.round(performance.now() - startedAt)}ms`,
    );
    return true;
  }

  private parse(body: string | undefined): ReceivedEvent | undefined {
    if (!body) return undefined;

    let envelope: unknown;
    try {
      envelope = JSON.parse(body);
    } catch {
      return undefined;
    }

    const detail = isRecord(envelope) ? envelope['detail'] : undefined;
    if (!isRecord(detail)) return undefined;

    const { eventId, eventType } = detail;
    if (typeof eventId !== 'string' || typeof eventType !== 'string') {
      return undefined;
    }

    return { eventId, eventType, payload: detail };
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
