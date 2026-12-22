import { registerAs, type ConfigType } from '@nestjs/config';
import { z } from 'zod';

const serverEnvironment = z.object({
  MCP_PORT: z.coerce.number().int().min(1).max(65_535).default(3_100),
  // Where assistants reach this server, without the /mcp path.
  MCP_PUBLIC_ORIGIN: z
    .url({ protocol: /^https?$/ })
    .refine((url) => new URL(url).origin === url, 'Must be an origin only'),
  MCP_CLIENT_ID: z.string().min(1),
  MCP_CLIENT_SECRET: z.string().min(1),
  KEYCLOAK_URL: z.url({ protocol: /^https?$/ }),
  KEYCLOAK_REALM: z.string().min(1),
  API_URL: z.url({ protocol: /^https?$/ }),
  API_AUDIENCE: z.string().min(1),
});

// Not environmentConfig: importing it from shared-infrastructure would load
// Prisma here. It shares its rules: an empty value counts as unset, and
// errors never echo a value.
export const serverConfig = registerAs('mcp-server', () => {
  const parsed = serverEnvironment.safeParse(
    Object.fromEntries(
      Object.entries(process.env).filter(([, value]) => value !== ''),
    ),
  );
  if (!parsed.success) {
    const issues = parsed.error.issues.map(
      (issue) => `  - ${issue.path.join('.')}: ${issue.message}`,
    );
    throw new Error(`Invalid MCP server environment:\n${issues.join('\n')}`);
  }
  const environment = parsed.data;
  return {
    port: environment.MCP_PORT,
    // The path McpModule serves by default.
    mcpUrl: `${environment.MCP_PUBLIC_ORIGIN}/mcp`,
    realmUrl: `${environment.KEYCLOAK_URL}/realms/${environment.KEYCLOAK_REALM}`,
    client: {
      id: environment.MCP_CLIENT_ID,
      secret: environment.MCP_CLIENT_SECRET,
    },
    api: { url: environment.API_URL, audience: environment.API_AUDIENCE },
  };
});

export type ServerConfig = ConfigType<typeof serverConfig>;
