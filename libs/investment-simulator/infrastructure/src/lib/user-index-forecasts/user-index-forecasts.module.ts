import { Module } from '@nestjs/common';
import {
  CreateUserIndexForecastUseCase,
  DeleteUserIndexForecastUseCase,
  EditUserIndexForecastUseCase,
  SimulationRepository,
  UserForecastIndexValuePathReader,
  UserIndexForecastRepository,
} from '@investflow/investment-simulator-application';
import { PrismaSimulationRepository } from '../simulations/persistence/prisma-simulation.repository';
import { UserIndexForecastController } from './http/user-index-forecast.controller';
import { PrismaUserForecastIndexValuePathReader } from './persistence/prisma-user-forecast-index-value-path-reader';
import { PrismaUserIndexForecastRepository } from './persistence/prisma-user-index-forecast.repository';
import { GetUserIndexForecastQueryHandler } from './queries/get-user-index-forecast.query-handler';
import { ListUserIndexForecastsQueryHandler } from './queries/list-user-index-forecasts.query-handler';

// Needs Clock and PrismaService from the host. Binds the simulation
// repository itself: an imported module cannot see its importer's providers.
@Module({
  controllers: [UserIndexForecastController],
  providers: [
    {
      provide: UserIndexForecastRepository,
      useClass: PrismaUserIndexForecastRepository,
    },
    {
      provide: UserForecastIndexValuePathReader,
      useClass: PrismaUserForecastIndexValuePathReader,
    },
    { provide: SimulationRepository, useClass: PrismaSimulationRepository },
    CreateUserIndexForecastUseCase,
    EditUserIndexForecastUseCase,
    DeleteUserIndexForecastUseCase,
    ListUserIndexForecastsQueryHandler,
    GetUserIndexForecastQueryHandler,
  ],
  exports: [UserIndexForecastRepository],
})
export class UserIndexForecastsModule {}
