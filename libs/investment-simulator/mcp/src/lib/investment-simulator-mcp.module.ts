import { Module } from '@nestjs/common';
import { InvestmentPlanApi } from './investment-plans/api/investment-plan-api';
import { InvestmentPlanTools } from './investment-plans/tools/investment-plan.tools';
import { OfferApi } from './offers/api/offer-api';
import { OfferTools } from './offers/tools/offer.tools';
import { SimulationComparisonApi } from './simulation-comparisons/api/simulation-comparison-api';
import { SimulationComparisonTools } from './simulation-comparisons/tools/simulation-comparison.tools';
import { SimulationApi } from './simulations/api/simulation-api';
import { SimulationResultReader } from './simulations/calculation/simulation-result-reader';
import { SimulationTools } from './simulations/tools/simulation.tools';
import { IndexForecastApi } from './index-forecasts/api/index-forecast-api';
import { IndexForecastTools } from './index-forecasts/tools/index-forecast.tools';
import { IndexHistoryApi } from './index-histories/api/index-history-api';
import { IndexHistoryTools } from './index-histories/tools/index-history.tools';

@Module({
  providers: [
    InvestmentPlanApi,
    InvestmentPlanTools,
    OfferApi,
    OfferTools,
    SimulationApi,
    SimulationResultReader,
    SimulationTools,
    SimulationComparisonApi,
    SimulationComparisonTools,
    IndexForecastApi,
    IndexForecastTools,
    IndexHistoryApi,
    IndexHistoryTools,
  ],
})
export class InvestmentSimulatorMcpModule {}
