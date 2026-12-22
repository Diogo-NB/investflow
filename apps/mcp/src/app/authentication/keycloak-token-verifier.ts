import {
  OAuthError,
  OAuthErrorCode,
  type AuthInfo,
} from '@modelcontextprotocol/server';
import { Inject, Injectable } from '@nestjs/common';
import type { McpTokenVerifier } from '@nestjs/mcp';
import { createRemoteJWKSet, errors, jwtVerify } from 'jose';
import { z } from 'zod';
import { serverConfig, type ServerConfig } from '../server.config';

const accessTokenClaims = z.object({
  sub: z.string().min(1),
  azp: z.string().min(1),
  exp: z.number(),
  scope: z.string().default(''),
});

const INVALID_TOKEN_ERRORS = [
  errors.JWSInvalid,
  errors.JWTInvalid,
  errors.JWSSignatureVerificationFailed,
  errors.JWTClaimValidationFailed,
  errors.JWTExpired,
  errors.JOSEAlgNotAllowed,
  errors.JWKSNoMatchingKey,
  z.ZodError,
];

@Injectable()
export class KeycloakTokenVerifier implements McpTokenVerifier {
  private readonly signingKeys: ReturnType<typeof createRemoteJWKSet>;

  constructor(@Inject(serverConfig.KEY) private readonly config: ServerConfig) {
    this.signingKeys = createRemoteJWKSet(
      new URL(`${config.realmUrl}/protocol/openid-connect/certs`),
    );
  }

  // Only a bad token is an OAuthError, which answers 401. When Keycloak cannot
  // be reached, a 401 would make the assistant discard a valid login.
  async verifyAccessToken(token: string): Promise<AuthInfo> {
    try {
      const { payload } = await jwtVerify(token, this.signingKeys, {
        issuer: this.config.realmUrl,
        audience: this.config.client.id,
        algorithms: ['RS256'],
      });
      const claims = accessTokenClaims.parse(payload);
      return {
        token,
        clientId: claims.azp,
        scopes: claims.scope.split(' ').filter(Boolean),
        expiresAt: claims.exp,
        // Checked above: this server's audience in Keycloak is its client id.
        resource: new URL(this.config.mcpUrl),
      };
    } catch (error: unknown) {
      if (INVALID_TOKEN_ERRORS.some((type) => error instanceof type)) {
        throw new OAuthError(
          OAuthErrorCode.InvalidToken,
          'Invalid access token',
        );
      }
      throw error;
    }
  }
}
