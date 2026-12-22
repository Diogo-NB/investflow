import { generateKeyPairSync, type KeyObject } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  Client,
  StreamableHTTPClientTransport,
} from '@modelcontextprotocol/client';
import { SignJWT } from 'jose';
import {
  createMcpRequestHandler,
  type HttpRequestHandler,
} from './mcp-request-handler';

const MCP_URL = 'https://mcp.test/mcp';
const METADATA_URL =
  'https://mcp.test/.well-known/oauth-protected-resource/mcp';
const KEY_ID = 'realm-key';

// Keycloak and the API, on one local HTTP server.
describe('createMcpRequestHandler', () => {
  const realmKeys = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const foreignKeys = generateKeyPairSync('rsa', { modulusLength: 2048 });
  let upstream: Server;
  let origin: string;
  let handle: HttpRequestHandler;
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
        exchanges.push(new URLSearchParams(body));
        answer(exchangeStatus, { access_token: 'api-token' });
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

  beforeEach(() => {
    exchangeStatus = 200;
    apiAnswer = { status: 200, body: { offers: [] } };
    exchanges = [];
    apiAuthorizations = [];
    handle = handlerFor(`${origin}/realms/investflow`);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => vi.restoreAllMocks());

  const handlerFor = (realmUrl: string) =>
    createMcpRequestHandler({
      port: 0,
      publicOrigin: 'https://mcp.test',
      realmUrl,
      client: { id: 'investflow-mcp', secret: 'secret' },
      api: { url: `${origin}/api`, audience: 'investflow-api' },
    });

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
    handle(
      new Request(MCP_URL, {
        method: 'POST',
        headers: accessToken ? { authorization: `Bearer ${accessToken}` } : {},
      }),
    );

  async function connect(accessToken: string): Promise<Client> {
    const client = new Client({ name: 'test', version: '1.0.0' });
    await client.connect(
      new StreamableHTTPClientTransport(new URL(MCP_URL), {
        fetch: (url, init) => handle(new Request(url, init)),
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
    const metadata = await handle(new Request(METADATA_URL));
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
    handle = handlerFor(unreachableRealm);

    const response = await post(await token({ iss: unreachableRealm }));

    expect(response.status).toBe(500);
  });

  it('calls the API with the exchanged token, never the assistant one', async () => {
    const assistantToken = await token();
    const client = await connect(assistantToken);

    const result = await client.callTool({ name: 'get_simulation_options' });

    expect(result.isError).toBeFalsy();
    expect(result.content).toEqual([{ type: 'text', text: '{"offers":[]}' }]);
    expect(Object.fromEntries(exchanges[0])).toMatchObject({
      subject_token: assistantToken,
      audience: 'investflow-api',
      client_id: 'investflow-mcp',
    });
    expect(apiAuthorizations).toEqual(['Bearer api-token']);
  });

  it('answers a failed exchange as a tool error without calling the API', async () => {
    exchangeStatus = 400;
    const client = await connect(await token());

    const result = await client.callTool({ name: 'get_simulation_options' });

    expect(result.isError).toBe(true);
    expect(JSON.stringify(result.content)).toContain('INVESTFLOW_UNAVAILABLE');
    expect(apiAuthorizations).toHaveLength(0);
  });
});
