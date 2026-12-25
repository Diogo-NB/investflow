import { Injectable } from '@nestjs/common';
import {
  Curve,
  EEconomicIndex,
  EOfferScope,
  IndexForecast,
  IndexValuesSource,
  Offer,
  SimulationCalculationPremises,
} from '@investflow/investment-simulator-domain';
import { AppError, Result } from '@investflow/shared-domain';
import { CurveNotFoundError } from '../../curves/curve-not-found.error';
import { CurveRepository } from '../../curves/curve.repository';
import { PUBLISHED_CURVE_NAMES } from '../../curves/shared/published-curve-names';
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
    private readonly curveRepository: CurveRepository,
    private readonly forecastRepository: IndexForecastRepository,
    private readonly simulationRepository: SimulationRepository,
  ) {}

  /** simulationId is the simulation being edited; null while creating one. */
  async resolve({
    ownerId,
    offerId,
    indexValuesSource: { forecastId, curveId },
    simulationId,
  }: {
    readonly ownerId: string;
    readonly offerId: string;
    readonly indexValuesSource: IndexValuesSource;
    readonly simulationId: string | null;
  }): Promise<Result<SimulationCalculationPremises, AppError>> {
    const offer = await this.offerRepository.findById(offerId);
    if (offer.isErr()) return offer;
    if (!offer.value.isVisibleTo(ownerId)) {
      return Result.err(new OfferNotFoundError(offer.value.id));
    }
    const usable = await this.checkOfferUse(offer.value, simulationId);
    if (usable.isErr()) return usable;

    if (forecastId) {
      const forecast = await this.findVisibleForecast(ownerId, forecastId);
      return forecast.isErr()
        ? forecast
        : this.onForecast(offer.value, forecast.value);
    }
    if (curveId) {
      const curve = await this.findVisibleCurve(ownerId, curveId);
      if (curve.isErr()) return curve;
      const { index, name, ownerId: curveOwnerId } = curve.value;
      // Clients that know no forecasts choose the market by its curve.
      return curveOwnerId === null && name === PUBLISHED_CURVE_NAMES[index]
        ? this.onMarket(offer.value, index)
        : Result.ok({ offer: offer.value, curve: curve.value, forecast: null });
    }
    const { basis } = offer.value.remunerationTerms;
    return basis
      ? this.onMarket(offer.value, basis.index)
      : Result.ok({ offer: offer.value, curve: null, forecast: null });
  }

  private async onMarket(
    offer: Offer,
    index: EEconomicIndex,
  ): Promise<Result<SimulationCalculationPremises, AppError>> {
    const forecast = await this.forecastRepository.findMarketForecast(index);
    return forecast.isErr() ? forecast : this.onForecast(offer, forecast.value);
  }

  // The published values are of the index of the forecast, so that one of
  // another index is refused by the rule that refuses a curve of another index.
  private async onForecast(
    offer: Offer,
    forecast: IndexForecast,
  ): Promise<Result<SimulationCalculationPremises, AppError>> {
    const { index } = forecast;
    const curve = await this.curveRepository.findSystemCurve(
      index,
      PUBLISHED_CURVE_NAMES[index],
    );
    return curve.map((value) => ({ offer, curve: value, forecast }));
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

  private async findVisibleCurve(
    ownerId: string,
    curveId: string,
  ): Promise<Result<Curve, AppError>> {
    const curve = await this.curveRepository.findById(curveId);
    return curve.isOk() && !curve.value.isVisibleTo(ownerId)
      ? Result.err(new CurveNotFoundError(curveId))
      : curve;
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
