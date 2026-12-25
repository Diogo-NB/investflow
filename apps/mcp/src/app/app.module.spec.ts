import { generateKeyPairSync, type KeyObject } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  Client,
  StreamableHTTPClientTransport,
} from '@modelcontextprotocol/client';
import { decodeJwt, SignJWT } from 'jose';
import { Logger, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from './app.module';
import { serverConfig, type ServerConfig } from './server.config';

// What assistants are told, not where this test listens.
const MCP_URL = 'https://mcp.test/mcp';
const METADATA_URL =
  'https://mcp.test/.well-known/oauth-protected-resource/mcp';
const KEY_ID = 'realm-key';

// Keycloak and the API, on one local HTTP server.
describe('AppModule', () => {
  const realmKeys = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const foreignKeys = generateKeyPairSync('rsa', { modulusLength: 2048 });
  let upstream: Server;
  let origin: string;
  let app: INestApplication;
  let serverUrl: string;
  let exchangeStatus: number;
  let apiAnswer: { status: number; body: unknown };
  let exchanges: URLSearchParams[];
  let apiAuthorizations: (string | undefined)[];

  beforeAll(async () => {
    upstream = createServer(async (request, response) => {
      const answer = (status: number, body: unknown) =>
        response
          .writeHead(status, { 'content-type': 'application/json' })
          .end(JSON.stringify(body));
      if (request.url?.endsWith('/certs')) {
        const jwk = realmKeys.publicKey.export({ format: 'jwk' });
        answer(200, {
          keys: [{ ...jwk, kid: KEY_ID, use: 'sig', alg: 'RS256' }],
        });
      } else if (request.url?.endsWith('/token')) {
        let body = '';
        for await (const chunk of request) body += chunk;
        const exchange = new URLSearchParams(body);
        exchanges.push(exchange);
        const { sub } = decodeJwt(exchange.get('subject_token') ?? '');
        answer(exchangeStatus, { access_token: `api-token-${sub}` });
      } else {
        apiAuthorizations.push(request.headers.authorization);
        answer(apiAnswer.status, apiAnswer.body);
      }
    });
    await new Promise<void>((resolve) =>
      upstream.listen(0, '127.0.0.1', resolve),
    );
    origin = `http://127.0.0.1:${(upstream.address() as AddressInfo).port}`;
  });

  afterAll(() => {
    upstream.closeAllConnections();
    upstream.close();
  });

  beforeEach(async () => {
    exchangeStatus = 200;
    apiAnswer = { status: 200, body: { items: [] } };
    exchanges = [];
    apiAuthorizations = [];
    await serve(`${origin}/realms/investflow`);
  });

  afterEach(() => app.close());

  async function serve(realmUrl: string): Promise<void> {
    const config: ServerConfig = {
      port: 0,
      mcpUrl: MCP_URL,
      realmUrl,
      client: { id: 'investflow-mcp', secret: 'secret' },
      api: { url: `${origin}/api`, audience: 'investflow-api' },
    };
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(serverConfig.KEY)
      .useValue(config)
      .compile();
    app = moduleRef.createNestApplication();
    Logger.overrideLogger(false);
    await app.listen(0, '127.0.0.1');
    serverUrl = await app.getUrl();
  }

  const token = (
    claims: Record<string, unknown> = {},
    key: KeyObject = realmKeys.privateKey,
  ) =>
    new SignJWT({
      iss: `${origin}/realms/investflow`,
      aud: 'investflow-mcp',
      azp: 'investflow-mcp-claude',
      sub: 'user-1',
      exp: Math.floor(Date.now() / 1000) + 300,
      ...claims,
    })
      .setProtectedHeader({ alg: 'RS256', kid: KEY_ID })
      .sign(key);

  const post = (accessToken?: string) =>
    fetch(`${serverUrl}/mcp`, {
      method: 'POST',
      headers: accessToken ? { authorization: `Bearer ${accessToken}` } : {},
    });

  async function connect(accessToken: string): Promise<Client> {
    const client = new Client({ name: 'test', version: '1.0.0' });
    await client.connect(
      new StreamableHTTPClientTransport(new URL(`${serverUrl}/mcp`), {
        requestInit: { headers: { authorization: `Bearer ${accessToken}` } },
      }),
    );
    return client;
  }

  it('points an unauthenticated assistant to the login', async () => {
    const response = await post();

    expect(response.status).toBe(401);
    expect(response.headers.get('www-authenticate')).toContain(
      `resource_metadata="${METADATA_URL}"`,
    );
    const metadata = await fetch(
      `${serverUrl}${new URL(METADATA_URL).pathname}`,
    );
    expect(await metadata.json()).toMatchObject({
      resource: MCP_URL,
      authorization_servers: [`${origin}/realms/investflow`],
    });
  });

  it.each([
    ['meant for the API', () => token({ aud: 'investflow-api' })],
    ['of another realm', () => token({ iss: `${origin}/realms/other` })],
    ['that expired', () => token({ exp: 1 })],
    ['signed by another key', () => token({}, foreignKeys.privateKey)],
    ['without a user', () => token({ sub: undefined })],
    ['that is not a JWT', async () => 'not-a-token'],
  ])('rejects a token %s', async (_case, invalidToken) => {
    const response = await post(await invalidToken());

    expect(response.status).toBe(401);
    expect(exchanges).toHaveLength(0);
  });

  it('does not reject the login while Keycloak is unreachable', async () => {
    const unreachableRealm = 'http://127.0.0.1:1/realms/investflow';
    await app.close();
    await serve(unreachableRealm);

    const response = await post(await token({ iss: unreachableRealm }));

    expect(response.status).toBe(500);
  });

  it('calls the API with the exchanged token, never the assistant one', async () => {
    const assistantToken = await token();
    const client = await connect(assistantToken);

    const result = await client.callTool({ name: 'get_latest_index_values' });

    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toEqual({ items: [] });
    expect(Object.fromEntries(exchanges[0])).toMatchObject({
      subject_token: assistantToken,
      audience: 'investflow-api',
      client_id: 'investflow-mcp',
    });
    expect(apiAuthorizations).toEqual(['Bearer api-token-user-1']);
  });

  it('answers a failed exchange as a tool error without calling the API', async () => {
    exchangeStatus = 400;
    const client = await connect(await token());

    const result = await client.callTool({ name: 'get_latest_index_values' });

    expect(result.isError).toBe(true);
    expect(JSON.stringify(result.content)).toContain('INVESTFLOW_UNAVAILABLE');
    expect(apiAuthorizations).toHaveLength(0);
  });

  it('exchanges once per call, and never shares a token between users', async () => {
    const clients = await Promise.all(
      ['user-1', 'user-2'].map(async (sub) => connect(await token({ sub }))),
    );

    await Promise.all(
      clients.flatMap((client) => [
        client.callTool({ name: 'get_latest_index_values' }),
        client.callTool({ name: 'get_latest_index_values' }),
      ]),
    );

    expect(exchanges).toHaveLength(4);
    expect(apiAuthorizations.toSorted()).toEqual([
      'Bearer api-token-user-1',
      'Bearer api-token-user-1',
      'Bearer api-token-user-2',
      'Bearer api-token-user-2',
    ]);
  });

  it('answers a health check without a login', async () => {
    const response = await fetch(`${serverUrl}/health-check`);

    expect(response.status).toBe(200);
  });

  it('serves the tools of every context', async () => {
    const client = await connect(await token());

    const names = (await client.listTools()).tools.map(({ name }) => name);

    expect(names).toEqual(
      expect.arrayContaining(['create_simulation', 'get_latest_index_values']),
    );
  });

  it('names only tools it serves in its instructions and tools', async () => {
    const client = await connect(await token());

    const { tools } = await client.listTools();
    const mentioned = [
      client.getInstructions(),
      ...tools.map(({ description, inputSchema }) =>
        [description, JSON.stringify(inputSchema)].join(' '),
      ),
    ].flatMap((text) => text?.match(/\b[a-z]+(_[a-z]+)+\b/g) ?? []);

    expect(mentioned).not.toHaveLength(0);
    expect(tools.map(({ name }) => name)).toEqual(
      expect.arrayContaining(mentioned),
    );
  });

  it('refuses unknown fields in every object a tool takes', async () => {
    const client = await connect(await token());

    const { tools } = await client.listTools();

    expect(
      tools.flatMap(({ name, inputSchema }) =>
        openObjectPaths(inputSchema, name),
      ),
    ).toEqual([]);
  });
});

function openObjectPaths(schema: unknown, path: string): string[] {
  if (typeof schema !== 'object' || schema === null) return [];
  const isOpen =
    'type' in schema &&
    schema.type === 'object' &&
    !(
      'additionalProperties' in schema && schema.additionalProperties === false
    );
  return [
    ...(isOpen ? [path] : []),
    ...Object.entries(schema).flatMap(([key, child]) =>
      openObjectPaths(child, `${path}.${key}`),
    ),
  ];
}
