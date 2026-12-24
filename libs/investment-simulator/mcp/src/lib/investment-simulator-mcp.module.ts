import { Module } from '@nestjs/common';
import { CurveApi } from './curves/api/curve-api';
import { CurveTools } from './curves/tools/curve.tools';
import { InvestmentPlanApi } from './investment-plans/api/investment-plan-api';
import { InvestmentPlanTools } from './investment-plans/tools/investment-plan.tools';
import { OfferApi } from './offers/api/offer-api';
import { OfferTools } from './offers/tools/offer.tools';
import { SimulationComparisonApi } from './simulation-comparisons/api/simulation-comparison-api';
import { SimulationComparisonTools } from './simulation-comparisons/tools/simulation-comparison.tools';
import { SimulationApi } from './simulations/api/simulation-api';
import { SimulationResultReader } from './simulations/calculation/simulation-result-reader';
import { SimulationTools } from './simulations/tools/simulation.tools';
import { UserIndexForecastApi } from './user-index-forecasts/api/user-index-forecast-api';
import { UserIndexForecastTools } from './user-index-forecasts/tools/user-index-forecast.tools';

@Module({
  providers: [
    CurveApi,
    CurveTools,
    InvestmentPlanApi,
    InvestmentPlanTools,
    OfferApi,
    OfferTools,
    SimulationApi,
    SimulationResultReader,
    SimulationTools,
    SimulationComparisonApi,
    SimulationComparisonTools,
    UserIndexForecastApi,
    UserIndexForecastTools,
  ],
})
export class InvestmentSimulatorMcpModule {}
