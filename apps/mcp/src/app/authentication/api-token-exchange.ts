import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { serverConfig, type ServerConfig } from '../server.config';

const REQUEST_TIMEOUT_MS = 10_000;
const ACCESS_TOKEN_TYPE = 'urn:ietf:params:oauth:token-type:access_token';

const tokenResponse = z.object({ access_token: z.string().min(1) });

// OAuth 2.0 Token Exchange (RFC 8693). MCP forbids passing the assistant's
// token to the API; Keycloak issues one for the same user meant for the API.
@Injectable()
export class ApiTokenExchange {
  constructor(
    @Inject(serverConfig.KEY) private readonly config: ServerConfig,
  ) {}

  async exchange(assistantToken: string): Promise<string> {
    const { realmUrl, client, api } = this.config;
    const response = await fetch(`${realmUrl}/protocol/openid-connect/token`, {
      method: 'POST',
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:token-exchange',
        subject_token: assistantToken,
        subject_token_type: ACCESS_TOKEN_TYPE,
        audience: api.audience,
        client_id: client.id,
        client_secret: client.secret,
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`Token exchange failed with status ${response.status}`);
    }
    return tokenResponse.parse(await response.json()).access_token;
  }
}
