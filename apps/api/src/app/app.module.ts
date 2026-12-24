import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { TerminusModule } from '@nestjs/terminus';
import {
  SharedInfrastructureModule,
  OutboxModule,
  SqsConsumersModule,
  JwtAuthGuard,
  AppExceptionFilter,
} from '@investflow/shared-infrastructure';
import {
  CdiCurveConsumer,
  InvestmentSimulatorInfrastructureModule,
  IpcaCurveConsumer,
  SelicCurveConsumer,
  SimulationCalculationConsumer,
  SimulationCalculationFailureConsumer,
  SimulationRecalculationConsumer,
} from '@investflow/investment-simulator-infrastructure';
import { PublishedIndexValuesHttpModule } from '@investflow/market-data-infrastructure';
import { AppController } from './app.controller';
import { AppHealth } from './app.health';
import { HTTP_INTERCEPTOR_PROVIDERS } from './http-interceptors.providers';
import { serverConfig } from './server.config';

@Module({
  imports: [
    SharedInfrastructureModule,
    ConfigModule.forFeature(serverConfig),
    OutboxModule,
    InvestmentSimulatorInfrastructureModule,
    PublishedIndexValuesHttpModule,
    SqsConsumersModule.register([
      {
        consumers: [SimulationCalculationConsumer],
        queueUrlConfigKey: 'SIMULATION_CALCULATIONS_QUEUE_URL',
      },
      {
        consumers: [SimulationCalculationFailureConsumer],
        queueUrlConfigKey: 'SIMULATION_CALCULATIONS_DLQ_URL',
      },
      {
        consumers: [SimulationRecalculationConsumer],
        queueUrlConfigKey: 'SIMULATION_RECALCULATIONS_QUEUE_URL',
      },
      {
        consumers: [CdiCurveConsumer, SelicCurveConsumer, IpcaCurveConsumer],
        queueUrlConfigKey: 'CURVE_PUBLISHED_INDEX_VALUES_QUEUE_URL',
      },
    ]),
    TerminusModule,
  ],
  controllers: [AppController],
  providers: [
    AppHealth,
    ...HTTP_INTERCEPTOR_PROVIDERS,
    { provide: APP_FILTER, useClass: AppExceptionFilter },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
  ],
})
export class AppModule {}
