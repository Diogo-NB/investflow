import {
  RecalculateForecastSimulationsCommand,
  RecalculateForecastSimulationsUseCase,
} from '@investflow/investment-simulator-application';
import { Result } from '@investflow/shared-domain';
import {
  PrismaService,
  type PostMigrationScript,
} from '@investflow/shared-infrastructure';

// Results on a forecast recorded the values revision of a curve, or were read
// from a user's curve that is now a forecast, so every one of them is outdated
// until it is calculated again.
export const recalculateForecastSimulations: PostMigrationScript = {
  id: '20261226-recalculate-forecast-simulations',
  async run(app) {
    const { client } = app.get(PrismaService, { strict: false });
    const recalculate = app.get(RecalculateForecastSimulationsUseCase, {
      strict: false,
    });
    // From the simulations, because a deleted forecast can still have some.
    const used = await client.simulation.findMany({
      where: { deletedAt: null, forecastId: { not: null } },
      distinct: ['forecastId'],
      select: { forecastId: true },
    });
    let calculationsRequested = 0;
    for (const { forecastId } of used) {
      if (!forecastId) continue;
      const requested = await recalculate.execute(
        RecalculateForecastSimulationsCommand.of(forecastId),
      );
      if (requested.isErr()) return requested;
      calculationsRequested += requested.value;
    }
    return Result.ok({ calculationsRequested });
  },
};
