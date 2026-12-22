import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { InvestFlowApi } from '@investflow/shared-mcp';
import { AuthenticationModule } from './authentication/authentication.module';
import { UserApiToken } from './authentication/user-api-token';
import { serverConfig, type ServerConfig } from './server.config';

// Global so each context's tools get the API without knowing how its users
// are authenticated.
@Global()
@Module({
  imports: [ConfigModule.forFeature(serverConfig), AuthenticationModule],
  providers: [
    {
      provide: InvestFlowApi,
      inject: [serverConfig.KEY, UserApiToken],
      useFactory: ({ api }: ServerConfig, token: UserApiToken) =>
        new InvestFlowApi(api.url, () => token.get()),
    },
  ],
  exports: [InvestFlowApi],
})
export class InvestFlowApiModule {}
