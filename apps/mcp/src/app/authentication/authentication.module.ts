import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { serverConfig } from '../server.config';
import { ApiTokenExchange } from './api-token-exchange';
import { KeycloakTokenVerifier } from './keycloak-token-verifier';
import { UserApiToken } from './user-api-token';

@Module({
  imports: [ConfigModule.forFeature(serverConfig)],
  providers: [ApiTokenExchange, KeycloakTokenVerifier, UserApiToken],
  exports: [KeycloakTokenVerifier, UserApiToken],
})
export class AuthenticationModule {}
