import { Module } from '@nestjs/common';
import {
  CreateUserIndexForecastUseCase,
  EditUserIndexForecastUseCase,
  UserForecastIndexValuePathReader,
  UserIndexForecastRepository,
} from '@investflow/investment-simulator-application';
import { UserIndexForecastController } from './http/user-index-forecast.controller';
import { PrismaUserForecastIndexValuePathReader } from './persistence/prisma-user-forecast-index-value-path-reader';
import { PrismaUserIndexForecastRepository } from './persistence/prisma-user-index-forecast.repository';
import { GetUserIndexForecastQueryHandler } from './queries/get-user-index-forecast.query-handler';
import { ListUserIndexForecastsQueryHandler } from './queries/list-user-index-forecasts.query-handler';

// Needs PrismaService from the host.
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
    CreateUserIndexForecastUseCase,
    EditUserIndexForecastUseCase,
    ListUserIndexForecastsQueryHandler,
    GetUserIndexForecastQueryHandler,
  ],
  exports: [UserIndexForecastRepository],
})
export class UserIndexForecastsModule {}
