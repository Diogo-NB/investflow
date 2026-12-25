import { Module } from '@nestjs/common';
import {
  CreateIndexForecastUseCase,
  DeleteIndexForecastUseCase,
  EditIndexForecastUseCase,
  SimulationRepository,
  ForecastIndexValuesUsedReader,
  IndexForecastRepository,
} from '@investflow/investment-simulator-application';
import { PrismaSimulationRepository } from '../simulations/persistence/prisma-simulation.repository';
import { IndexForecastController } from './http/index-forecast.controller';
import { PrismaForecastIndexValuesUsedReader } from './persistence/prisma-forecast-index-values-used-reader';
import { PrismaIndexForecastRepository } from './persistence/prisma-index-forecast.repository';
import { GetIndexForecastQueryHandler } from './queries/get-index-forecast.query-handler';
import { ListIndexForecastsQueryHandler } from './queries/list-index-forecasts.query-handler';

// Needs Clock and PrismaService from the host. Binds the simulation
// repository itself: an imported module cannot see its importer's providers.
@Module({
  controllers: [IndexForecastController],
  providers: [
    {
      provide: IndexForecastRepository,
      useClass: PrismaIndexForecastRepository,
    },
    {
      provide: ForecastIndexValuesUsedReader,
      useClass: PrismaForecastIndexValuesUsedReader,
    },
    { provide: SimulationRepository, useClass: PrismaSimulationRepository },
    CreateIndexForecastUseCase,
    EditIndexForecastUseCase,
    DeleteIndexForecastUseCase,
    ListIndexForecastsQueryHandler,
    GetIndexForecastQueryHandler,
  ],
  exports: [IndexForecastRepository],
})
export class IndexForecastsModule {}
