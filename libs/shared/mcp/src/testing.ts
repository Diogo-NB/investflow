import { Global, Module, type Type } from '@nestjs/common';
import { McpModule } from '@nestjs/mcp';
import { connectMcpClient } from '@nestjs/mcp/testing';
import { Test, type TestingModule } from '@nestjs/testing';
import { vi } from 'vitest';
import { InvestFlowApi } from './lib/api-client/investflow-api';
import { ToolCallsModule } from './lib/tools/tool-calls.module';

const API_URL = 'http://api.test/api';

@Global()
@Module({
  providers: [
    {
      provide: InvestFlowApi,
      useValue: new InvestFlowApi(API_URL, async () => 'api-token'),
    },
  ],
  exports: [InvestFlowApi],
})
class TestApiModule {}

interface ApiAnswer {
  readonly status?: number;
  readonly body?: unknown;
}

/**
 * A module's tools as an assistant reaches them, over an API whose answers are
 * set by "METHOD /path". A list answers in turn, repeating its last one.
 */
export class ToolTestBench {
  readonly requests: { readonly route: string; readonly body: unknown }[] = [];

  private constructor(
    private readonly app: TestingModule,
    readonly client: Awaited<ReturnType<typeof connectMcpClient>>,
    private readonly routes: Record<string, ApiAnswer | ApiAnswer[]>,
  ) {}

  static async create(
    toolsModule: Type,
    routes: Record<string, ApiAnswer | ApiAnswer[]> = {},
  ): Promise<ToolTestBench> {
    const app = await Test.createTestingModule({
      imports: [
        McpModule.forRoot({ name: 'test', version: '1.0.0' }),
        ToolCallsModule,
        TestApiModule,
        toolsModule,
      ],
    }).compile();
    const bench = new ToolTestBench(app, await connectMcpClient(app), routes);
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) =>
      bench.answer(String(url), init),
    );
    return bench;
  }

  async call(name: string, input: Record<string, unknown> = {}) {
    const result = await this.client.callTool({ name, arguments: input });
    const [content] = result.content;
    return {
      isError: result.isError === true,
      text: content.type === 'text' ? content.text : '',
      answer: result.structuredContent as Record<string, unknown> | undefined,
    };
  }

  async close(): Promise<void> {
    await this.client.close();
    await this.app.close();
  }

  private answer(url: string, init?: RequestInit): Response {
    const route = `${init?.method} ${url.replace(API_URL, '')}`;
    this.requests.push({
      route,
      body: init?.body ? JSON.parse(String(init.body)) : null,
    });
    const answers = this.routes[route];
    const answer = Array.isArray(answers)
      ? answers.length > 1
        ? answers.shift()
        : answers[0]
      : answers;
    if (!answer) throw new Error(`No answer set for ${route}`);
    return answer.body === undefined
      ? new Response(null, { status: answer.status ?? 204 })
      : Response.json(answer.body, { status: answer.status ?? 200 });
  }
}
