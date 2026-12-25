import { Injectable } from '@nestjs/common';
import {
  EOfferScope,
  IndexForecast,
  Offer,
  SimulationCalculationPremises,
} from '@investflow/investment-simulator-domain';
import { AppError, Result } from '@investflow/shared-domain';
import { IndexHistoryRepository } from '../../index-histories/index-history.repository';
import { OfferNotFoundError } from '../../offers/offer-not-found.error';
import { OfferRepository } from '../../offers/offer.repository';
import { IndexForecastNotFoundError } from '../../index-forecasts/index-forecast-not-found.error';
import { IndexForecastRepository } from '../../index-forecasts/index-forecast.repository';
import { SimulationRepository } from '../simulation.repository';

// Finds what a request chose. Premises the owner cannot use are reported as
// missing, like deleted ones.
@Injectable()
export class SimulationPremisesService {
  constructor(
    private readonly offerRepository: OfferRepository,
    private readonly historyRepository: IndexHistoryRepository,
    private readonly forecastRepository: IndexForecastRepository,
    private readonly simulationRepository: SimulationRepository,
  ) {}

  /** simulationId is the simulation being edited; null while creating one. */
  async resolve({
    ownerId,
    offerId,
    forecastId,
    simulationId,
  }: {
    readonly ownerId: string;
    readonly offerId: string;
    // Null for the market's, or for a fixed rate.
    readonly forecastId: string | null;
    readonly simulationId: string | null;
  }): Promise<Result<SimulationCalculationPremises, AppError>> {
    const offer = await this.offerRepository.findById(offerId);
    if (offer.isErr()) return offer;
    if (!offer.value.isVisibleTo(ownerId)) {
      return Result.err(new OfferNotFoundError(offer.value.id));
    }
    const usable = await this.checkOfferUse(offer.value, simulationId);
    if (usable.isErr()) return usable;

    const { basis } = offer.value.remunerationTerms;
    const chosen = forecastId
      ? this.findVisibleForecast(ownerId, forecastId)
      : basis && this.forecastRepository.findMarketForecast(basis.index);
    if (!chosen) return Result.ok({ offer: offer.value, indexValues: null });
    const forecast = await chosen;
    if (forecast.isErr()) return forecast;
    // Of the index of the forecast, so that the domain refuses one of another
    // index than the offer's.
    const history = await this.historyRepository.findByIndex(
      forecast.value.index,
    );
    return history.map((value) => ({
      offer: offer.value,
      indexValues: { history: value, forecast: forecast.value },
    }));
  }

  private async findVisibleForecast(
    ownerId: string,
    forecastId: string,
  ): Promise<Result<IndexForecast, AppError>> {
    const forecast = await this.forecastRepository.findById(forecastId);
    return forecast.isOk() && !forecast.value.isVisibleTo(ownerId)
      ? Result.err(new IndexForecastNotFoundError(forecastId))
      : forecast;
  }

  // A simulation's own terms belong to it alone. Two concurrent requests could
  // both pass; the screen never makes them, and only on the caller's own
  // offer, so no lock guards it.
  private async checkOfferUse(
    offer: Offer,
    simulationId: string | null,
  ): Promise<Result<void, AppError>> {
    if (offer.scope !== EOfferScope.SIMULATION) return Result.ok(undefined);
    const users = await this.simulationRepository.findIdsByOffer(offer.id);
    if (users.isErr()) return users;
    return users.value.some((id) => id !== simulationId)
      ? Result.err(new OfferNotFoundError(offer.id))
      : Result.ok(undefined);
  }
}
