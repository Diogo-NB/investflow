import { registerInvestmentSimulatorTools } from '@investflow/investment-simulator-mcp';
import { InvestFlowApi } from '@investflow/shared-mcp';
import {
  createMcpHandler,
  McpServer,
  requireBearerAuth,
} from '@modelcontextprotocol/server';
import { ApiTokenExchange } from './authentication/api-token-exchange';
import { KeycloakTokenVerifier } from './authentication/keycloak-token-verifier';
import type { ServerConfig } from './server.config';

const MCP_PATH = '/mcp';
// RFC 9728: the resource's path follows the well-known prefix.
const RESOURCE_METADATA_PATH = `/.well-known/oauth-protected-resource${MCP_PATH}`;

export type HttpRequestHandler = (request: Request) => Promise<Response>;

export function createMcpRequestHandler(
  config: ServerConfig,
): HttpRequestHandler {
  const tokenExchange = new ApiTokenExchange(config);
  const authenticate = requireBearerAuth({
    verifier: new KeycloakTokenVerifier(config.realmUrl, config.client.id),
    resourceMetadataUrl: `${config.publicOrigin}${RESOURCE_METADATA_PATH}`,
  });
  // Built per request, so one user's API token never serves another.
  const mcp = createMcpHandler(({ authInfo }) => {
    if (!authInfo) throw new Error('MCP request without authentication');
    let apiToken: Promise<string> | undefined;
    const api = new InvestFlowApi(
      config.api.url,
      () => (apiToken ??= tokenExchange.exchange(authInfo.token)),
    );
    const server = new McpServer({ name: 'investflow', version: '1.0.0' });
    registerInvestmentSimulatorTools(server, api);
    return server;
  });

  return async (request) => {
    switch (new URL(request.url).pathname) {
      case '/health-check':
        return Response.json({ status: 'ok' });
      // How an assistant finds the login: a 401 points here, and this names
      // Keycloak.
      case RESOURCE_METADATA_PATH:
        return Response.json({
          resource: `${config.publicOrigin}${MCP_PATH}`,
          authorization_servers: [config.realmUrl],
          bearer_methods_supported: ['header'],
          scopes_supported: ['openid'],
          resource_name: 'InvestFlow',
        });
      case MCP_PATH: {
        const authentication = await authenticate(request);
        return authentication instanceof Response
          ? authentication
          : mcp.fetch(request, { authInfo: authentication });
      }
      default:
        return new Response(null, { status: 404 });
    }
  };
}
