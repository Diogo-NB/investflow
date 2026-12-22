import { Injectable } from '@nestjs/common';
import type { McpContext } from '@nestjs/mcp';
import { CurrentToolCall } from '@investflow/shared-mcp';
import { ApiTokenExchange } from './api-token-exchange';

/** The API token of the user whose call is being served. */
@Injectable()
export class UserApiToken {
  // Keyed by call, so a call that reads the API many times exchanges once and
  // no token outlives the call or reaches another user's.
  private readonly tokens = new WeakMap<McpContext, Promise<string>>();

  constructor(
    private readonly currentCall: CurrentToolCall,
    private readonly tokenExchange: ApiTokenExchange,
  ) {}

  get(): Promise<string> {
    const { context } = this.currentCall;
    const known = this.tokens.get(context);
    if (known) return known;
    if (!context.authInfo)
      throw new Error('Tool call without a signed-in user');
    const token = this.tokenExchange.exchange(context.authInfo.token);
    this.tokens.set(context, token);
    return token;
  }
}
