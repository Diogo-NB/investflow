import { Injectable } from '@nestjs/common';
import {
  Curve,
  EOfferScope,
  InvestmentInputs,
  Offer,
  SimulationCalculationPremises,
} from '@investflow/investment-simulator-domain';
import { AppError, Result } from '@investflow/shared-domain';
import { CurveNotFoundError } from '../../curves/curve-not-found.error';
import { CurveRepository } from '../../curves/curve.repository';
import { PUBLISHED_CURVE_NAMES } from '../../curves/shared/published-curve-names';
import { OfferNotFoundError } from '../../offers/offer-not-found.error';
import { OfferRepository } from '../../offers/offer.repository';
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
  async resolve(
    ownerId: string,
    offerId: string,
    investment: InvestmentInputs,
    simulationId: string | null,
  ): Promise<Result<SimulationCalculationPremises, AppError>> {
    const offer = await this.offerRepository.findById(offerId);
    if (offer.isErr()) return offer;
    if (!offer.value.isVisibleTo(ownerId)) {
      return Result.err(new OfferNotFoundError(offer.value.id));
    }
    const usable = await this.checkOfferUse(offer.value, simulationId);
    if (usable.isErr()) return usable;

    const { curveId, forecastId } = investment;
    if (forecastId) {
      return this.onForecast(ownerId, offer.value, forecastId);
    }
    const curve = curveId
      ? await this.findVisibleCurve(ownerId, curveId)
      : await this.findMarketCurve(offer.value);
    return curve.map((value) => ({
      offer: offer.value,
      curve: value,
      forecast: null,
    }));
  }

  // Of the index of the forecast, so that one of another index is refused by
  // the rule that refuses a curve of another index.
  private async onForecast(
    ownerId: string,
    offer: Offer,
    forecastId: string,
  ): Promise<Result<SimulationCalculationPremises, AppError>> {
    const forecast = await this.forecastRepository.findOwned(
      forecastId,
      ownerId,
    );
    if (forecast.isErr()) return forecast;
    const { index } = forecast.value;
    const curve = await this.curveRepository.findSystemCurve(
      index,
      PUBLISHED_CURVE_NAMES[index],
    );
    return curve.map((value) => ({
      offer,
      curve: value,
      forecast: forecast.value,
    }));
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

  // Null for a fixed rate, which reads no index.
  private async findMarketCurve({
    remunerationTerms: { basis },
  }: Offer): Promise<Result<Curve | null, AppError>> {
    return basis
      ? this.curveRepository.findSystemCurve(
          basis.index,
          PUBLISHED_CURVE_NAMES[basis.index],
        )
      : Result.ok(null);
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
