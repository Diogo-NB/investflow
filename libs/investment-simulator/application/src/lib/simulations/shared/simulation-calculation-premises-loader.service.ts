import { Injectable } from '@nestjs/common';
import {
  Simulation,
  SimulationCalculationPremises,
} from '@investflow/investment-simulator-domain';
import { AppError, Result } from '@investflow/shared-domain';
import { CurveRepository } from '../../curves/curve.repository';
import { OfferRepository } from '../../offers/offer.repository';
import { UserIndexForecastRepository } from '../../user-index-forecasts/user-index-forecast.repository';

// Loads what a saved simulation is calculated from, as it is now. A deleted
// premise is reported as missing.
@Injectable()
export class SimulationCalculationPremisesLoader {
  constructor(
    private readonly offerRepository: OfferRepository,
    private readonly curveRepository: CurveRepository,
    private readonly userForecastRepository: UserIndexForecastRepository,
  ) {}

  async load({
    offerId,
    investment: { curveId, userForecastId },
  }: Simulation): Promise<Result<SimulationCalculationPremises, AppError>> {
    const offer = await this.offerRepository.findById(offerId);
    if (offer.isErr()) return offer;
    const curve = curveId
      ? await this.curveRepository.findById(curveId)
      : Result.ok(null);
    if (curve.isErr()) return curve;
    const userForecast = userForecastId
      ? await this.userForecastRepository.findById(userForecastId)
      : Result.ok(null);
    if (userForecast.isErr()) return userForecast;
    return Result.ok({
      offer: offer.value,
      curve: curve.value,
      userForecast: userForecast.value,
    });
  }
}
