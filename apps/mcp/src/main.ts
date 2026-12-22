import { createServer } from 'node:http';
import { toNodeHandler } from '@modelcontextprotocol/node';
import { createMcpRequestHandler } from './app/mcp-request-handler';
import { readServerConfig } from './app/server.config';

const config = readServerConfig(process.env);
const server = createServer(
  toNodeHandler(
    { fetch: createMcpRequestHandler(config) },
    { onerror: (error) => console.error('MCP request failed:', error) },
  ),
);
server.on('error', (error) => {
  console.error('MCP server failed:', error);
  process.exitCode = 1;
});
server.listen(config.port, () =>
  console.log(`MCP server is running on ${config.publicOrigin}/mcp`),
);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => server.close());
}
