import { Module } from '@nestjs/common';
import {
  BuildIndexForecastValuesUsedUseCase,
  CreateIndexForecastUseCase,
  DeleteIndexForecastUseCase,
  EditIndexForecastUseCase,
  SimulationRepository,
  IndexForecastRepository,
} from '@investflow/investment-simulator-application';
import { IndexHistoriesModule } from '../index-histories/index-histories.module';
import { PrismaSimulationRepository } from '../simulations/persistence/prisma-simulation.repository';
import { IndexForecastController } from './http/index-forecast.controller';
import { PrismaIndexForecastRepository } from './persistence/prisma-index-forecast.repository';
import { GetIndexForecastQueryHandler } from './queries/get-index-forecast.query-handler';
import { ListIndexForecastsQueryHandler } from './queries/list-index-forecasts.query-handler';

// Needs Clock and PrismaService from the host. Binds the simulation
// repository itself: an imported module cannot see its importer's providers.
@Module({
  imports: [IndexHistoriesModule],
  controllers: [IndexForecastController],
  providers: [
    {
      provide: IndexForecastRepository,
      useClass: PrismaIndexForecastRepository,
    },
    { provide: SimulationRepository, useClass: PrismaSimulationRepository },
    CreateIndexForecastUseCase,
    EditIndexForecastUseCase,
    DeleteIndexForecastUseCase,
    BuildIndexForecastValuesUsedUseCase,
    ListIndexForecastsQueryHandler,
    GetIndexForecastQueryHandler,
  ],
  exports: [IndexForecastRepository],
})
export class IndexForecastsModule {}
