import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import {
  IndexForecastSurveyImportModule,
  PublishedIndexValuesImportModule,
} from '@investflow/market-data-infrastructure';
import { ClockModule, PrismaModule } from '@investflow/shared-infrastructure';

// Without OutboxModule: each job exits right after committing, so the API's
// poller publishes the events it records.
@Global()
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ClockModule,
    PrismaModule,
  ],
  exports: [ClockModule],
})
class ImporterInfrastructureModule {}

@Module({
  imports: [
    ImporterInfrastructureModule,
    PublishedIndexValuesImportModule,
    IndexForecastSurveyImportModule,
  ],
})
export class ImporterModule {}
