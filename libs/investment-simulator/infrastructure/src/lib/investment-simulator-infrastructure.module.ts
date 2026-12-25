import { Module } from '@nestjs/common';
import {
  BuildSimulationComparisonUseCase,
  ComparedSimulationReader,
  CreateSimulationUseCase,
  DeleteSimulationUseCase,
  EditSimulationUseCase,
  CalculateSimulationUseCase,
  FailSimulationCalculationUseCase,
  IndexForecastsInUseReader,
  RecalculateCurveSimulationsUseCase,
  ReportForecastsChangedByPublicationUseCase,
  RecalculateOfferSimulationsUseCase,
  RecalculateSimulationUseCase,
  RecalculateForecastSimulationsUseCase,
  SimulationAssumptionsReader,
  SimulationCalculationPremisesLoader,
  SimulationResultValidityReader,
  SimulationPremisesService,
  SimulationRepository,
} from '@investflow/investment-simulator-application';
import {
  InvestmentCalculator,
  SimulationCalculationService,
} from '@investflow/investment-simulator-domain';
import { BusinessCalendarController } from './business-calendar/http/business-calendar.controller';
import { GetBusinessCalendarQueryHandler } from './business-calendar/queries/get-business-calendar.query-handler';
import { SimulationController } from './simulations/http/simulation.controller';
import { SimulationCalculationFailureConsumer } from './simulations/messaging/simulation-calculation-failure.consumer';
import { SimulationRecalculationConsumer } from './simulations/messaging/simulation-recalculation.consumer';
import { SimulationCalculationConsumer } from './simulations/messaging/simulation-calculation.consumer';
import { PrismaSimulationRepository } from './simulations/persistence/prisma-simulation.repository';
import { PrismaSimulationAssumptionsReader } from './simulations/persistence/prisma-simulation-assumptions-reader';
import { PrismaSimulationInputFingerprintReader } from './simulations/persistence/prisma-simulation-input-fingerprint-reader';
import { PrismaSimulationResultValidityReader } from './simulations/persistence/prisma-simulation-result-validity-reader';
import { ListSimulationMonthlyBalancesQueryHandler } from './simulations/queries/list-simulation-monthly-balances.query-handler';
import { ListSimulationsQueryHandler } from './simulations/queries/list-simulations.query-handler';
import { SimulationComparisonController } from './simulation-comparisons/http/simulation-comparison.controller';
import { PrismaComparedSimulationReader } from './simulation-comparisons/persistence/prisma-compared-simulation-reader';
import { GetSimulationComparisonQueryHandler } from './simulation-comparisons/queries/get-simulation-comparison.query-handler';
import { SimulationWorkspaceController } from './simulation-workspaces/http/simulation-workspace.controller';
import { GetSimulationOptionsQueryHandler } from './simulation-workspaces/queries/get-simulation-options.query-handler';
import { GetSimulationWorkspaceQueryHandler } from './simulation-workspaces/queries/get-simulation-workspace.query-handler';
import { CurvesModule } from './curves/curves.module';
import { InvestmentPlansModule } from './investment-plans/investment-plans.module';
import { OffersModule } from './offers/offers.module';
import { PrismaIndexForecastsInUseReader } from './index-forecasts/persistence/prisma-index-forecasts-in-use-reader';
import { IndexForecastsModule } from './index-forecasts/index-forecasts.module';

@Module({
  imports: [
    CurvesModule,
    OffersModule,
    InvestmentPlansModule,
    IndexForecastsModule,
  ],
  controllers: [
    SimulationController,
    SimulationWorkspaceController,
    SimulationComparisonController,
    BusinessCalendarController,
  ],
  providers: [
    { provide: InvestmentCalculator, useValue: new InvestmentCalculator() },
    {
      provide: SimulationCalculationService,
      useFactory: (calculator: InvestmentCalculator) =>
        new SimulationCalculationService(calculator),
      inject: [InvestmentCalculator],
    },
    GetBusinessCalendarQueryHandler,
    { provide: SimulationRepository, useClass: PrismaSimulationRepository },
    SimulationPremisesService,
    SimulationCalculationPremisesLoader,
    CreateSimulationUseCase,
    EditSimulationUseCase,
    DeleteSimulationUseCase,
    RecalculateSimulationUseCase,
    CalculateSimulationUseCase,
    FailSimulationCalculationUseCase,
    SimulationCalculationConsumer,
    SimulationCalculationFailureConsumer,
    RecalculateOfferSimulationsUseCase,
    RecalculateCurveSimulationsUseCase,
    RecalculateForecastSimulationsUseCase,
    {
      provide: IndexForecastsInUseReader,
      useClass: PrismaIndexForecastsInUseReader,
    },
    ReportForecastsChangedByPublicationUseCase,
    SimulationRecalculationConsumer,
    {
      provide: SimulationAssumptionsReader,
      useClass: PrismaSimulationAssumptionsReader,
    },
    PrismaSimulationInputFingerprintReader,
    {
      provide: SimulationResultValidityReader,
      useClass: PrismaSimulationResultValidityReader,
    },
    ListSimulationsQueryHandler,
    ListSimulationMonthlyBalancesQueryHandler,
    GetSimulationOptionsQueryHandler,
    GetSimulationWorkspaceQueryHandler,
    {
      provide: ComparedSimulationReader,
      useClass: PrismaComparedSimulationReader,
    },
    BuildSimulationComparisonUseCase,
    GetSimulationComparisonQueryHandler,
  ],
})
export class InvestmentSimulatorInfrastructureModule {}
