import {
  OAuthError,
  OAuthErrorCode,
  type AuthInfo,
  type OAuthTokenVerifier,
} from '@modelcontextprotocol/server';
import { createRemoteJWKSet, errors, jwtVerify } from 'jose';
import { z } from 'zod';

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

export class KeycloakTokenVerifier implements OAuthTokenVerifier {
  private readonly signingKeys: ReturnType<typeof createRemoteJWKSet>;

  constructor(
    private readonly realmUrl: string,
    private readonly audience: string,
  ) {
    this.signingKeys = createRemoteJWKSet(
      new URL(`${realmUrl}/protocol/openid-connect/certs`),
    );
  }

  // Only a bad token is an OAuthError, which answers 401. When Keycloak cannot
  // be reached, a 401 would make the assistant discard a valid login.
  async verifyAccessToken(token: string): Promise<AuthInfo> {
    try {
      const { payload } = await jwtVerify(token, this.signingKeys, {
        issuer: this.realmUrl,
        audience: this.audience,
        algorithms: ['RS256'],
      });
      const claims = accessTokenClaims.parse(payload);
      return {
        token,
        clientId: claims.azp,
        scopes: claims.scope.split(' ').filter(Boolean),
        expiresAt: claims.exp,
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
