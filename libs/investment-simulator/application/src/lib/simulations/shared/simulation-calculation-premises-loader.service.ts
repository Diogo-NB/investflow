import { Injectable } from '@nestjs/common';
import {
  Simulation,
  SimulationCalculationPremises,
  SimulationCalculationService,
} from '@investflow/investment-simulator-domain';
import { AppError, Result } from '@investflow/shared-domain';
import { IndexHistoryRepository } from '../../index-histories/index-history.repository';
import { OfferRepository } from '../../offers/offer.repository';
import { IndexForecastRepository } from '../../index-forecasts/index-forecast.repository';

// Loads what a saved simulation is calculated from, as it is now. A deleted
// premise is reported as missing.
@Injectable()
export class SimulationCalculationPremisesLoader {
  constructor(
    private readonly offerRepository: OfferRepository,
    private readonly historyRepository: IndexHistoryRepository,
    private readonly forecastRepository: IndexForecastRepository,
  ) {}

  async load({
    termsSource,
    investment: { forecastId },
  }: Simulation): Promise<Result<SimulationCalculationPremises, AppError>> {
    const offer = termsSource.offerId
      ? await this.offerRepository.findById(termsSource.offerId)
      : Result.ok(null);
    if (offer.isErr()) return offer;
    const terms = SimulationCalculationService.termsOf(
      termsSource,
      offer.value,
    );
    const resolved = offer.value
      ? { offer: offer.value }
      : { offer: null, ownTerms: terms };
    if (!forecastId) {
      return Result.ok({ ...resolved, indexValues: null });
    }
    // Before the published values: they are committed before they raise the
    // forecast's revision, so whoever reads the new revision finds them. A result
    // read the other way around could keep old values under it.
    const forecast = await this.forecastRepository.findById(forecastId);
    if (forecast.isErr()) return forecast;
    const history = await this.historyRepository.findByIndex(
      forecast.value.index,
    );
    return history.map((value) => ({
      ...resolved,
      indexValues: { history: value, forecast: forecast.value },
    }));
  }
}
