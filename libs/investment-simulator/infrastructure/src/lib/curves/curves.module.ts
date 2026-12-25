import { Module } from '@nestjs/common';
import {
  ApplyIndexForecastSurveyUseCase,
  ApplyPublishedIndexValuesUseCase,
  CreateCurveUseCase,
  CurveRepository,
  DeleteCurveUseCase,
  DuplicateCurveUseCase,
  EditCurveUseCase,
  IndexForecastRepository,
} from '@investflow/investment-simulator-application';
import { PrismaIndexForecastRepository } from '../index-forecasts/persistence/prisma-index-forecast.repository';
import { CurveController } from './http/curve.controller';
import { PublishedIndexValuesConsumer } from './messaging/published-index-values.consumer';
import { PrismaCurveRepository } from './persistence/prisma-curve.repository';
import { GetCurveQueryHandler } from './queries/get-curve.query-handler';
import { ListCurvesQueryHandler } from './queries/list-curves.query-handler';
import { EconomicIndexController } from '../index-histories/http/economic-index.controller';
import { GetEconomicIndexQueryHandler } from '../index-histories/queries/get-economic-index.query-handler';
import { ListEconomicIndexesQueryHandler } from '../index-histories/queries/list-economic-indexes.query-handler';

// Needs Clock and PrismaService from the host. Seed and import processes use
// it without HTTP to write system curves through the use cases.
@Module({
  controllers: [CurveController, EconomicIndexController],
  providers: [
    { provide: CurveRepository, useClass: PrismaCurveRepository },
    {
      provide: IndexForecastRepository,
      useClass: PrismaIndexForecastRepository,
    },
    ApplyPublishedIndexValuesUseCase,
    ApplyIndexForecastSurveyUseCase,
    PublishedIndexValuesConsumer,
    CreateCurveUseCase,
    EditCurveUseCase,
    DuplicateCurveUseCase,
    DeleteCurveUseCase,
    ListCurvesQueryHandler,
    GetCurveQueryHandler,
    GetEconomicIndexQueryHandler,
    ListEconomicIndexesQueryHandler,
  ],
  exports: [CurveRepository, CreateCurveUseCase],
})
export class CurvesModule {}
