import { Injectable } from '@nestjs/common';
import {
  IndexForecast,
  Offer,
  TitleTerms,
  type TitleTermsNotAllowedError,
  SimulationCalculationService,
  type SimulationTermsSource,
  SimulationCalculationPremises,
} from '@investflow/investment-simulator-domain';
import { AppError, Result } from '@investflow/shared-domain';
import { IndexHistoryRepository } from '../../index-histories/index-history.repository';
import { OfferNotFoundError } from '../../offers/offer-not-found.error';
import { OfferRepository } from '../../offers/offer.repository';
import { IndexForecastNotFoundError } from '../../index-forecasts/index-forecast-not-found.error';
import { IndexForecastRepository } from '../../index-forecasts/index-forecast.repository';

import type { SimulationTermsInput } from './simulation-command-input.type';

// Finds what a request chose. Premises the owner cannot use are reported as
// missing, like deleted ones.
@Injectable()
export class SimulationPremisesService {
  constructor(
    private readonly offerRepository: OfferRepository,
    private readonly historyRepository: IndexHistoryRepository,
    private readonly forecastRepository: IndexForecastRepository,
  ) {}

  static validateTermsSource(
    source: SimulationTermsInput,
  ): Result<SimulationTermsSource, TitleTermsNotAllowedError> {
    if (!source.ownTerms) {
      return Result.ok({
        offerId: source.offerId,
        ownTerms: null,
        basedOnOfferId: null,
      });
    }
    return TitleTerms.create(source.ownTerms).map((ownTerms) => ({
      offerId: null,
      basedOnOfferId: source.basedOnOfferId,
      ownTerms,
    }));
  }

  async resolve({
    ownerId,
    termsSource,
    forecastId,
  }: {
    readonly ownerId: string;
    readonly termsSource: SimulationTermsSource;
    readonly forecastId: string | null;
  }): Promise<Result<SimulationCalculationPremises, AppError>> {
    const offer = termsSource.offerId
      ? await this.findVisibleOffer(ownerId, termsSource.offerId)
      : Result.ok(null);
    if (offer.isErr()) return offer;
    const terms = SimulationCalculationService.termsOf({
      offer: offer.value,
      ownTerms: termsSource.ownTerms,
    });
    const { basis } = terms.remunerationTerms;
    const chosen = forecastId
      ? this.findVisibleForecast(ownerId, forecastId)
      : basis && this.forecastRepository.findMarketForecast(basis.index);
    if (!chosen)
      return Result.ok({ offer: offer.value, terms, indexValues: null });
    const forecast = await chosen;
    if (forecast.isErr()) return forecast;
    // Of the index of the forecast, so that the domain refuses one of another
    // index than the offer's.
    const history = await this.historyRepository.findByIndex(
      forecast.value.index,
    );
    return history.map((value) => ({
      offer: offer.value,
      terms,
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

  async findVisibleOffer(
    ownerId: string,
    offerId: string,
  ): Promise<Result<Offer, AppError>> {
    const offer = await this.offerRepository.findById(offerId);
    return offer.isOk() && !offer.value.isVisibleTo(ownerId)
      ? Result.err(new OfferNotFoundError(offerId))
      : offer;
  }
}
