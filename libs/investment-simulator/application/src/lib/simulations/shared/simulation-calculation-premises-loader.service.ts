import { Injectable } from '@nestjs/common';
import {
  Simulation,
  SimulationCalculationPremises,
} from '@investflow/investment-simulator-domain';
import { AppError, Result } from '@investflow/shared-domain';
import { CurveRepository } from '../../curves/curve.repository';
import { OfferRepository } from '../../offers/offer.repository';
import { IndexForecastRepository } from '../../index-forecasts/index-forecast.repository';

// Loads what a saved simulation is calculated from, as it is now. A deleted
// premise is reported as missing.
@Injectable()
export class SimulationCalculationPremisesLoader {
  constructor(
    private readonly offerRepository: OfferRepository,
    private readonly curveRepository: CurveRepository,
    private readonly forecastRepository: IndexForecastRepository,
  ) {}

  async load({
    offerId,
    investment: { curveId, forecastId },
  }: Simulation): Promise<Result<SimulationCalculationPremises, AppError>> {
    const offer = await this.offerRepository.findById(offerId);
    if (offer.isErr()) return offer;
    const curve = curveId
      ? await this.curveRepository.findById(curveId)
      : Result.ok(null);
    if (curve.isErr()) return curve;
    const forecast = forecastId
      ? await this.forecastRepository.findById(forecastId)
      : Result.ok(null);
    if (forecast.isErr()) return forecast;
    return Result.ok({
      offer: offer.value,
      curve: curve.value,
      forecast: forecast.value,
    });
  }
}
