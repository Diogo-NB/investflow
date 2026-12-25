import { Injectable, Logger, Module } from '@nestjs/common';
import { z } from 'zod';
import { ToolTestBench } from '../../testing';
import { InvestFlowApi } from '../api-client/investflow-api';
import { InvestFlowTool } from './investflow-tool.decorator';
import { PendingWorkWaiter, pendingWorkAnswer } from './pending-work-waiter';
import { ToolRequest } from './tool-request';

const report = z.object({ status: z.string() });

class DeleteReportRequest extends ToolRequest({
  reportId: z.string().min(3),
}) {}

@Injectable()
class ReportTools {
  constructor(
    private readonly api: InvestFlowApi,
    private readonly pendingWork: PendingWorkWaiter,
  ) {}

  @InvestFlowTool({
    name: 'read_report',
    title: 'Ver relatório',
    description: 'Reads a report.',
    effect: 'read',
    output: report,
  })
  async read() {
    return report.parse(await this.api.get('/report'));
  }

  @InvestFlowTool({
    name: 'build_report',
    title: 'Gerar relatório',
    description: 'Builds a report.',
    effect: 'create',
    output: pendingWorkAnswer(report),
  })
  async build() {
    await this.api.post('/report', {});
    return this.pendingWork.answerAfterSaving({
      reference: { reportId: 'report-1' },
      readLaterWith: 'read_report',
      read: () => this.read(),
      isPending: ({ status }) => status === 'BUILDING',
      toOutcome: (current) => current,
    });
  }

  @InvestFlowTool({
    name: 'delete_report',
    title: 'Excluir relatório',
    description: 'Deletes the report.',
    effect: 'change',
    output: z.object({ deletedReportId: z.string() }),
  })
  async delete({ reportId }: DeleteReportRequest) {
    await this.api.delete(`/report/${reportId}`);
    return { deletedReportId: reportId };
  }
}

@Module({ providers: [ReportTools] })
class ReportModule {}

describe('InvestFlowTool', () => {
  let bench: ToolTestBench;
  let logged: string[];

  beforeEach(() => {
    logged = [];
  });

  afterEach(async () => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    await bench.close();
  });

  async function serve(
    routes: Parameters<typeof ToolTestBench.create>[1] = {},
  ): Promise<void> {
    bench = await ToolTestBench.create(ReportModule, routes);
    // The testing module installs its own logger while it compiles.
    const record = (message: unknown) => void logged.push(String(message));
    Logger.overrideLogger({ log: record, error: record, warn: record });
  }

  describe('any tool', () => {
    it('answers what it declares, dropping what the API adds', async () => {
      await serve({
        'GET /report': { body: { status: 'READY', internal: 'x' } },
      });

      const { answer, text } = await bench.call('read_report');

      expect(answer).toEqual({ status: 'READY' });
      expect(JSON.parse(text)).toEqual(answer);
      expect(logged).toContainEqual(
        expect.stringMatching(/^read_report answered in \d+ ms$/),
      );
    });

    it('declares its effect and output to the assistant', async () => {
      await serve();

      const { tools } = await bench.client.listTools();

      expect(
        Object.fromEntries(
          tools.map(({ name, annotations }) => [
            name,
            [annotations?.readOnlyHint, annotations?.destructiveHint],
          ]),
        ),
      ).toEqual({
        read_report: [true, undefined],
        build_report: [false, false],
        delete_report: [false, true],
      });
      expect(tools.every(({ outputSchema }) => outputSchema)).toBe(true);
    });

    it('validates its input with the request class of its method', async () => {
      await serve({ 'DELETE /report/abc': {} });

      expect(
        await bench.call('delete_report', { reportId: 'a' }),
      ).toMatchObject({
        isError: true,
        text: expect.stringContaining('reportId'),
      });
      expect(bench.requests).toHaveLength(0);
      expect(
        (await bench.call('delete_report', { reportId: 'abc' })).answer,
      ).toEqual({ deletedReportId: 'abc' });
    });

    it('refuses unknown input, naming it', async () => {
      await serve();

      expect(
        await bench.call('delete_report', { reportId: 'abc', folder: 'x' }),
      ).toMatchObject({
        isError: true,
        text: expect.stringContaining('folder'),
      });
      expect(await bench.call('read_report', { folder: 'x' })).toMatchObject({
        isError: true,
        text: expect.stringContaining('folder'),
      });
      expect(bench.requests).toHaveLength(0);
    });

    it('refuses to start with a parameter that is not a request class', () => {
      expect(() => {
        class WrongTools {
          @InvestFlowTool({
            name: 'wrong',
            title: 'Errado',
            description: 'Takes a plain object.',
            effect: 'read',
            output: report,
          })
          async read(request: { status: string }) {
            return request;
          }
        }
        return WrongTools;
      }).toThrow('WrongTools.read must take a ToolRequest class');
    });

    it('passes an expected API error through', async () => {
      const error = {
        code: 'REPORT_NOT_FOUND',
        message: 'Relatório não encontrado.',
        details: { field: 'id' },
      };
      await serve({
        'GET /report': { status: 404, body: { statusCode: 404, ...error } },
      });

      const { isError, text } = await bench.call('read_report');

      expect(isError).toBe(true);
      expect(JSON.parse(text)).toEqual(error);
      expect(logged).toContainEqual(
        expect.stringMatching(/^read_report rejected in .*REPORT_NOT_FOUND$/),
      );
    });

    it.each([
      ['a server failure', { status: 500, body: { code: 'X', message: 'y' } }],
      ['an unknown body', { status: 401, body: { message: 'Unauthorized' } }],
      ['a renamed field', { body: { state: 'READY' } }],
    ])('hides and records the cause of %s', async (_case, answer) => {
      await serve({
        'GET /report': answer,
      });

      const { isError, text } = await bench.call('read_report');

      expect(isError).toBe(true);
      expect(JSON.parse(text).code).toBe('INVESTFLOW_UNAVAILABLE');
      expect(logged).toContainEqual(
        expect.stringMatching(/^read_report failed in /),
      );
    });
  });

  describe('a tool whose work finishes later', () => {
    const building = { body: { status: 'BUILDING' } };
    const ready = { body: { status: 'READY' } };

    it('waits for the outcome', async () => {
      await serve({
        'POST /report': {},
        'GET /report': [building, ready],
      });

      const { answer } = await bench.call('build_report');

      expect(answer).toEqual({
        state: 'DONE',
        reference: { reportId: 'report-1' },
        nextStep: null,
        outcome: { status: 'READY' },
      });
    });

    it('answers a provisional outcome after 5 seconds', async () => {
      await serve({
        'POST /report': {},
        'GET /report': building,
      });
      vi.useFakeTimers();

      const call = bench.call('build_report');
      await vi.advanceTimersByTimeAsync(6_000);

      expect((await call).answer).toMatchObject({
        state: 'PENDING',
        nextStep: expect.stringContaining('read_report'),
        outcome: { status: 'BUILDING' },
      });
    });

    it('does not report started work as failed when its outcome is unreadable', async () => {
      await serve({
        'POST /report': {},
        'GET /report': { status: 500, body: {} },
      });

      const { isError, answer } = await bench.call('build_report');

      expect(isError).toBe(false);
      expect(answer).toMatchObject({
        state: 'UNREADABLE',
        reference: { reportId: 'report-1' },
        nextStep: expect.stringContaining('do not repeat'),
      });
      expect(logged).toContainEqual(
        expect.stringMatching(/^build_report saved, but .* unreadable/),
      );
    });

    it('reports work that could not be started as an error', async () => {
      await serve({
        'POST /report': { status: 422, body: { code: 'NO', message: 'Não.' } },
      });

      expect((await bench.call('build_report')).isError).toBe(true);
      expect(bench.requests).toHaveLength(1);
    });

    it('stops reading once the call is cancelled', async () => {
      await serve({
        'POST /report': {},
        'GET /report': building,
      });
      const cancellation = new AbortController();
      const call = bench.client.callTool(
        { name: 'build_report', arguments: {} },
        { signal: cancellation.signal },
      );
      setTimeout(() => cancellation.abort(), 50);
      await expect(call).rejects.toThrow();
      await new Promise((resolve) => setTimeout(resolve, 2_200));

      // The creation, the first reading, and the one already scheduled.
      expect(bench.requests.length).toBeLessThanOrEqual(3);
    });
  });
});
