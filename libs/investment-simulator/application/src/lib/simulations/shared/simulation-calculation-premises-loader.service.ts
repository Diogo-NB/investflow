import { Injectable } from '@nestjs/common';
import {
  Curve,
  IndexForecast,
  Simulation,
  SimulationCalculationPremises,
} from '@investflow/investment-simulator-domain';
import { AppError, Result } from '@investflow/shared-domain';
import { CurveRepository } from '../../curves/curve.repository';
import { PUBLISHED_CURVE_NAMES } from '../../curves/shared/published-curve-names';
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
    // Before the curve: published values are committed before they raise the
    // forecast's revision, so whoever reads the new revision finds them. A result
    // read the other way around could keep old values under it.
    const forecast = forecastId
      ? await this.forecastRepository.findById(forecastId)
      : Result.ok(null);
    if (forecast.isErr()) return forecast;
    const curve = await this.loadCurve(curveId, forecast.value);
    if (curve.isErr()) return curve;
    return Result.ok({
      offer: offer.value,
      curve: curve.value,
      forecast: forecast.value,
    });
  }

  private async loadCurve(
    curveId: string | null,
    forecast: IndexForecast | null,
  ): Promise<Result<Curve | null, AppError>> {
    if (forecast) {
      return this.curveRepository.findSystemCurve(
        forecast.index,
        PUBLISHED_CURVE_NAMES[forecast.index],
      );
    }
    return curveId ? this.curveRepository.findById(curveId) : Result.ok(null);
  }
}
