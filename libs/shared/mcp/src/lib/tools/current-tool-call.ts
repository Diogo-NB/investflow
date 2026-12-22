import { AsyncLocalStorage } from 'node:async_hooks';
import { Injectable } from '@nestjs/common';
import type { McpContext } from '@nestjs/mcp';

/**
 * The tool call being served. Providers are shared by every user, so whose
 * token to use, and whether the call was cancelled, is read from here.
 */
@Injectable()
export class CurrentToolCall {
  private readonly storage = new AsyncLocalStorage<McpContext>();

  run<T>(call: McpContext, work: () => T): T {
    return this.storage.run(call, work);
  }

  get context(): McpContext {
    const context = this.storage.getStore();
    if (!context) throw new Error('No tool call is being served');
    return context;
  }
}
