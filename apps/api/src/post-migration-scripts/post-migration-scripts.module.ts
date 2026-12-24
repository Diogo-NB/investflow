import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { InvestmentSimulatorInfrastructureModule } from '@investflow/investment-simulator-infrastructure';
import { ClockModule, PrismaModule } from '@investflow/shared-infrastructure';

// Without OutboxModule: the process exits right after committing, so the API's
// poller publishes the events its scripts record.
@Global()
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ClockModule,
    PrismaModule,
  ],
  exports: [ClockModule],
})
class PostMigrationScriptsInfrastructureModule {}

@Module({
  imports: [
    PostMigrationScriptsInfrastructureModule,
    InvestmentSimulatorInfrastructureModule,
  ],
})
export class PostMigrationScriptsModule {}
