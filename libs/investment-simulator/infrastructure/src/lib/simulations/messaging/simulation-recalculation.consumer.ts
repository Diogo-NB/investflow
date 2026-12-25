import { Injectable, Logger } from '@nestjs/common';
import {
  CheckForecastAgainstPublicationCommand,
  CheckForecastAgainstPublicationUseCase,
  RecalculateCurveSimulationsCommand,
  RecalculateCurveSimulationsUseCase,
  RecalculateOfferSimulationsCommand,
  RecalculateOfferSimulationsUseCase,
  RecalculateForecastSimulationsCommand,
  RecalculateForecastSimulationsUseCase,
  RequestForecastPublicationChecksCommand,
  RequestForecastPublicationChecksUseCase,
} from '@investflow/investment-simulator-application';
import { OnEvent } from '@investflow/shared-infrastructure';
import { aggregateIdOf } from './simulation-calculation.consumer';

// Every change a calculation reads, to an offer, a curve, or a forecast.
// Throwing leaves the message in the queue, which retries it and finally
// dead-letters it; no consumer reads that dead-letter queue, since a failed
// fan-out wrote nothing. A check of a forecast that is lost there is covered by
// the one of the next publication.
@Injectable()
export class SimulationRecalculationConsumer {
  private readonly logger = new Logger(SimulationRecalculationConsumer.name);

  constructor(
    private readonly recalculateOfferSimulations: RecalculateOfferSimulationsUseCase,
    private readonly recalculateCurveSimulations: RecalculateCurveSimulationsUseCase,
    private readonly recalculateForecastSimulations: RecalculateForecastSimulationsUseCase,
    private readonly requestForecastPublicationChecks: RequestForecastPublicationChecksUseCase,
    private readonly checkForecastAgainstPublication: CheckForecastAgainstPublicationUseCase,
  ) {}

  @OnEvent('OfferTermsChanged')
  onOfferTermsChanged(payload: Record<string, unknown>): Promise<void> {
    return this.recalculateOffer(payload);
  }

  @OnEvent('OfferDeleted')
  onOfferDeleted(payload: Record<string, unknown>): Promise<void> {
    return this.recalculateOffer(payload);
  }

  @OnEvent('CurveValuesChanged')
  onCurveValuesChanged(payload: Record<string, unknown>): Promise<void> {
    return this.recalculateCurve(payload);
  }

  @OnEvent('CurveDeleted')
  onCurveDeleted(payload: Record<string, unknown>): Promise<void> {
    return this.recalculateCurve(payload);
  }

  @OnEvent('CurvePublishedValuesApplied')
  async onCurvePublishedValuesApplied(
    payload: Record<string, unknown>,
  ): Promise<void> {
    const curveId = aggregateIdOf(payload);
    const result = await this.requestForecastPublicationChecks.execute(
      RequestForecastPublicationChecksCommand.of(curveId),
    );
    if (result.isErr()) throw result.error;
    this.logger.log(
      `Requested ${result.value} forecast check(s) for CurvePublishedValuesApplied curveId=${curveId}`,
    );
  }

  @OnEvent('IndexForecastPublicationCheckRequested')
  async onIndexForecastPublicationCheckRequested(
    payload: Record<string, unknown>,
  ): Promise<void> {
    const result = await this.checkForecastAgainstPublication.execute(
      CheckForecastAgainstPublicationCommand.of(aggregateIdOf(payload)),
    );
    if (result.isErr()) throw result.error;
  }

  @OnEvent('IndexForecastValuesChanged')
  async onIndexForecastValuesChanged(
    payload: Record<string, unknown>,
  ): Promise<void> {
    const forecastId = aggregateIdOf(payload);
    const result = await this.recalculateForecastSimulations.execute(
      RecalculateForecastSimulationsCommand.of(forecastId),
    );
    if (result.isErr()) throw result.error;
    this.logger.log(
      `Requested ${result.value} calculation(s) for IndexForecastValuesChanged forecastId=${forecastId}`,
    );
  }

  private async recalculateOffer(
    payload: Record<string, unknown>,
  ): Promise<void> {
    const offerId = aggregateIdOf(payload);
    const result = await this.recalculateOfferSimulations.execute(
      RecalculateOfferSimulationsCommand.of(offerId),
    );
    if (result.isErr()) throw result.error;
    this.logger.log(
      `Requested ${result.value} calculation(s) for ${String(payload['eventType'])} offerId=${offerId}`,
    );
  }

  private async recalculateCurve(
    payload: Record<string, unknown>,
  ): Promise<void> {
    const curveId = aggregateIdOf(payload);
    const result = await this.recalculateCurveSimulations.execute(
      RecalculateCurveSimulationsCommand.of(curveId),
    );
    if (result.isErr()) throw result.error;
    this.logger.log(
      `Requested ${result.value} calculation(s) for ${String(payload['eventType'])} curveId=${curveId}`,
    );
  }
}
