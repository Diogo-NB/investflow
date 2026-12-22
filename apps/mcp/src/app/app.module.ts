import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { McpModule } from '@nestjs/mcp';
import { InvestmentSimulatorMcpModule } from '@investflow/investment-simulator-mcp';
import { MarketDataMcpModule } from '@investflow/market-data-mcp';
import { ToolCallsModule } from '@investflow/shared-mcp';
import { AuthenticationModule } from './authentication/authentication.module';
import { KeycloakTokenVerifier } from './authentication/keycloak-token-verifier';
import { HealthController } from './health.controller';
import { InvestFlowApiModule } from './investflow-api.module';
import { SERVER_INSTRUCTIONS } from './server-instructions';
import { serverConfig, type ServerConfig } from './server.config';

@Module({
  imports: [
    ConfigModule.forRoot(),
    ConfigModule.forFeature(serverConfig),
    McpModule.forRootAsync({
      imports: [ConfigModule.forFeature(serverConfig), AuthenticationModule],
      inject: [serverConfig.KEY, KeycloakTokenVerifier],
      useFactory: (config: ServerConfig, verifier: KeycloakTokenVerifier) => ({
        name: 'investflow',
        version: '1.0.0',
        instructions: SERVER_INSTRUCTIONS,
        auth: {
          verifier,
          resource: config.mcpUrl,
          resourceName: 'InvestFlow',
          authorizationServers: [config.realmUrl],
          scopesSupported: ['openid'],
        },
      }),
    }),
    ToolCallsModule,
    InvestFlowApiModule,
    InvestmentSimulatorMcpModule,
    MarketDataMcpModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
