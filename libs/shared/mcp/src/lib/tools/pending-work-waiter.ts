import { Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import { CurrentToolCall } from './current-tool-call';

const READ_INTERVAL_MS = 1_000;
// Long enough for what the API usually finishes in a second or two; slower work
// is answered as pending, so the user is not left waiting.
const WAIT_LIMIT_MS = 5_000;

export function pendingWorkAnswer<Outcome extends z.ZodObject>(
  outcome: Outcome,
) {
  return z.object({
    state: z
      .enum(['DONE', 'PENDING', 'UNREADABLE'])
      .describe(
        'DONE: outcome is final. PENDING: it is not final yet, and outcome is ' +
          'provisional. UNREADABLE: it was saved, but its outcome could not be read',
      ),
    reference: z
      .record(z.string(), z.string())
      .describe('Ids to use in later calls'),
    nextStep: z.string().nullable().describe('What to do unless it is DONE'),
    outcome: outcome.nullable(),
  });
}

/** Work the API finishes after answering, such as a calculation. */
export interface PendingWork<Reading, Outcome> {
  // Ids of what the call acted on, answered even when the outcome is not.
  readonly reference: Readonly<Record<string, string>>;
  // The tool that reads the outcome later, from the reference.
  readonly readLaterWith: string;
  readonly read: () => Promise<Reading>;
  readonly isPending: (reading: Reading) => boolean;
  // Called once, for the last reading.
  readonly toOutcome: (reading: Reading) => Outcome | Promise<Outcome>;
}

export interface PendingWorkAnswer<Outcome> {
  readonly state: 'DONE' | 'PENDING' | 'UNREADABLE';
  readonly reference: Record<string, string>;
  readonly nextStep: string | null;
  readonly outcome: Outcome | null;
}

/** Waits a little for pending work, then answers with what there is. */
@Injectable()
export class PendingWorkWaiter {
  private readonly logger = new Logger(PendingWorkWaiter.name);

  constructor(private readonly currentCall: CurrentToolCall) {}

  async answer<Reading, Outcome>(
    work: PendingWork<Reading, Outcome>,
  ): Promise<PendingWorkAnswer<Outcome>> {
    const reading = await this.readUntilDone(work);
    const isPending = work.isPending(reading);
    return {
      state: isPending ? 'PENDING' : 'DONE',
      reference: { ...work.reference },
      nextStep: isPending
        ? `Tell the user it is not final yet, and call ${work.readLaterWith} again in a moment.`
        : null,
      outcome: await work.toOutcome(reading),
    };
  }

  /**
   * For work a save started: failing to read it must not look like failing to
   * save, which would invite the assistant to repeat a creation.
   */
  async answerAfterSaving<Reading, Outcome>(
    work: PendingWork<Reading, Outcome>,
  ): Promise<PendingWorkAnswer<Outcome>> {
    try {
      return await this.answer(work);
    } catch (error: unknown) {
      this.logger.error(
        `${this.currentCall.context.name} saved, but its outcome is unreadable: ${error}`,
        error instanceof Error ? error.stack : undefined,
      );
      return {
        state: 'UNREADABLE',
        reference: { ...work.reference },
        nextStep: `It was saved: do not repeat this call. Read it later with ${work.readLaterWith}.`,
        outcome: null,
      };
    }
  }

  private async readUntilDone<Reading>({
    read,
    isPending,
  }: Pick<PendingWork<Reading, unknown>, 'read' | 'isPending'>) {
    const { signal } = this.currentCall.context;
    const deadline = Date.now() + WAIT_LIMIT_MS;
    let reading = await read();
    while (isPending(reading) && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, READ_INTERVAL_MS));
      if (signal.aborted) break;
      reading = await read();
    }
    return reading;
  }
}
