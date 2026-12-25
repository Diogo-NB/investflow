import { Module } from '@nestjs/common';
import {
  ApplyIndexForecastSurveyUseCase,
  ApplyPublishedIndexValuesUseCase,
  IndexHistoryRepository,
  IndexForecastRepository,
} from '@investflow/investment-simulator-application';
import { PrismaIndexForecastRepository } from '../index-forecasts/persistence/prisma-index-forecast.repository';
import { PublishedIndexValuesConsumer } from './messaging/published-index-values.consumer';
import { PrismaIndexHistoryRepository } from './persistence/prisma-index-history.repository';
import { EconomicIndexController } from '../index-histories/http/economic-index.controller';
import { GetEconomicIndexQueryHandler } from '../index-histories/queries/get-economic-index.query-handler';
import { ListEconomicIndexesQueryHandler } from '../index-histories/queries/list-economic-indexes.query-handler';

// Needs Clock and PrismaService from the host. The seed uses it without HTTP to
// apply published values.
@Module({
  controllers: [EconomicIndexController],
  providers: [
    { provide: IndexHistoryRepository, useClass: PrismaIndexHistoryRepository },
    {
      provide: IndexForecastRepository,
      useClass: PrismaIndexForecastRepository,
    },
    ApplyPublishedIndexValuesUseCase,
    ApplyIndexForecastSurveyUseCase,
    PublishedIndexValuesConsumer,
    GetEconomicIndexQueryHandler,
    ListEconomicIndexesQueryHandler,
  ],
  exports: [IndexHistoryRepository, ApplyPublishedIndexValuesUseCase],
})
export class IndexHistoriesModule {}
