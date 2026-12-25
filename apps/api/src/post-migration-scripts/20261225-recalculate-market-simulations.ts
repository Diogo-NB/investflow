import {
  IndexForecastRepository,
  RecalculateForecastSimulationsCommand,
  RecalculateForecastSimulationsUseCase,
} from '@investflow/investment-simulator-application';
import { EEconomicIndex } from '@investflow/investment-simulator-domain';
import { Result } from '@investflow/shared-domain';
import type { PostMigrationScript } from '@investflow/shared-infrastructure';

// Results on the market recorded the values revision of a curve, and now record
// that of its forecast, so every one of them is outdated until it is calculated
// again.
export const recalculateMarketSimulations: PostMigrationScript = {
  id: '20261225-recalculate-market-simulations',
  async run(app) {
    const forecasts = app.get(IndexForecastRepository, { strict: false });
    const recalculate = app.get(RecalculateForecastSimulationsUseCase, {
      strict: false,
    });
    const calculationsRequested: Record<string, number> = {};
    for (const index of Object.values(EEconomicIndex)) {
      const market = await forecasts.findMarketForecast(index);
      if (market.isErr()) return market;
      const requested = await recalculate.execute(
        RecalculateForecastSimulationsCommand.of(market.value.id),
      );
      if (requested.isErr()) return requested;
      calculationsRequested[index] = requested.value;
    }
    return Result.ok({ calculationsRequested });
  },
};
