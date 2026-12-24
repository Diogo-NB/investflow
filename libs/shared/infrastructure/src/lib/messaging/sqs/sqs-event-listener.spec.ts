import { Logger } from '@nestjs/common';
import { DeleteMessageCommand, SQSClient } from '@aws-sdk/client-sqs';
import { EventDispatcher } from '../consumers/event-dispatcher.service';
import { SqsEventListener } from './sqs-event-listener';

const detail = { eventId: 'event-1', eventType: 'TestHappened', value: 1 };
const consumer = {};

function message(body: string) {
  return { MessageId: 'message-1', ReceiptHandle: 'receipt-1', Body: body };
}

function eventBridgeBody(eventDetail: unknown = detail) {
  return JSON.stringify({ 'detail-type': 'TestHappened', detail: eventDetail });
}

function createFixture(consumers: readonly object[] = [consumer]) {
  const send = vi.fn().mockResolvedValue({});
  const dispatch = vi.fn().mockResolvedValue(undefined);
  const listener = new SqsEventListener(
    { send } as unknown as SQSClient,
    'queue-url',
    consumers,
    { dispatch } as unknown as EventDispatcher,
  );
  return { listener, send, dispatch };
}

describe('SqsEventListener', () => {
  afterEach(() => vi.restoreAllMocks());

  it('dispatches the EventBridge detail and deletes the message', async () => {
    const { listener, send, dispatch } = createFixture();

    await listener.process(message(eventBridgeBody()));

    expect(dispatch).toHaveBeenCalledWith(consumer, {
      eventId: 'event-1',
      eventType: 'TestHappened',
      payload: detail,
    });
    const command = send.mock.calls[0][0] as DeleteMessageCommand;
    expect(command.input).toEqual({
      QueueUrl: 'queue-url',
      ReceiptHandle: 'receipt-1',
    });
  });

  it('keeps the message for retry when handling fails', async () => {
    const { listener, send, dispatch } = createFixture();
    dispatch.mockRejectedValueOnce(new Error('handler failed'));

    await listener.process(message(eventBridgeBody()));

    expect(send).not.toHaveBeenCalled();
  });

  describe('with several consumers', () => {
    class FirstConsumer {}
    class SecondConsumer {}
    class ThirdConsumer {}
    const consumers = [
      new FirstConsumer(),
      new SecondConsumer(),
      new ThirdConsumer(),
    ];

    it('runs every consumer, then deletes the message once', async () => {
      const { listener, send, dispatch } = createFixture(consumers);

      await listener.process(message(eventBridgeBody()));

      expect(dispatch.mock.calls.map(([called]) => called)).toEqual(consumers);
      expect(send).toHaveBeenCalledOnce();
    });

    it('runs the others when one fails, names it, and keeps the message', async () => {
      const warn = vi
        .spyOn(Logger.prototype, 'warn')
        .mockImplementation(() => undefined);
      const { listener, send, dispatch } = createFixture(consumers);
      dispatch.mockResolvedValueOnce(undefined);
      dispatch.mockRejectedValueOnce(new Error('handler failed'));

      await listener.process(message(eventBridgeBody()));

      expect(dispatch.mock.calls.map(([called]) => called)).toEqual(consumers);
      expect(send).not.toHaveBeenCalled();
      expect(warn).toHaveBeenCalledOnce();
      expect(warn.mock.calls[0][0]).toContain('SecondConsumer');
    });

    it('deletes the redelivered message once the failed one succeeds', async () => {
      vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      const { listener, send, dispatch } = createFixture(consumers);
      dispatch.mockRejectedValueOnce(new Error('handler failed'));

      await listener.process(message(eventBridgeBody()));
      await listener.process(message(eventBridgeBody()));

      expect(send).toHaveBeenCalledOnce();
    });
  });

  it('resolves when deleting a handled message fails, leaving it to redelivery', async () => {
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const { listener, send } = createFixture();
    send.mockRejectedValueOnce(new Error('delete failed'));

    await expect(
      listener.process(message(eventBridgeBody())),
    ).resolves.toBeUndefined();
    expect(Logger.prototype.warn).toHaveBeenCalled();
  });

  it.each([
    ['invalid JSON', 'not json'],
    ['no detail', JSON.stringify({ source: 'x' })],
    ['no event ID', eventBridgeBody({ eventType: 'TestHappened' })],
  ])('leaves a message with %s for the dead-letter queue', async (_, body) => {
    const { listener, send, dispatch } = createFixture();

    await listener.process(message(body));

    expect(dispatch).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });
});
