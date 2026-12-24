import { Injectable, Logger } from '@nestjs/common';
import {
  RecalculateCurveSimulationsCommand,
  RecalculateCurveSimulationsUseCase,
  RecalculateIndexUserForecastSimulationsCommand,
  RecalculateIndexUserForecastSimulationsUseCase,
  RecalculateOfferSimulationsCommand,
  RecalculateOfferSimulationsUseCase,
  RecalculateUserForecastSimulationsCommand,
  RecalculateUserForecastSimulationsUseCase,
} from '@investflow/investment-simulator-application';
import { OnEvent } from '@investflow/shared-infrastructure';
import { z } from 'zod';
import type { CurvePublishedValuesApplied } from '@investflow/investment-simulator-domain';
import { aggregateIdOf } from './simulation-calculation.consumer';

const curvePublishedValuesApplied = z.object({
  previousPublishedThrough: z.iso.date(),
}) satisfies z.ZodType<
  Pick<CurvePublishedValuesApplied, 'previousPublishedThrough'>
>;

// Every change a calculation reads, to an offer, a curve, or a user's forecast. Throwing leaves the message
// in the queue, which retries it and finally dead-letters it; no consumer
// reads that dead-letter queue, since a failed fan-out wrote nothing.
@Injectable()
export class SimulationRecalculationConsumer {
  private readonly logger = new Logger(SimulationRecalculationConsumer.name);

  constructor(
    private readonly recalculateOfferSimulations: RecalculateOfferSimulationsUseCase,
    private readonly recalculateCurveSimulations: RecalculateCurveSimulationsUseCase,
    private readonly recalculateUserForecastSimulations: RecalculateUserForecastSimulationsUseCase,
    private readonly recalculateIndexUserForecastSimulations: RecalculateIndexUserForecastSimulationsUseCase,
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

  // Raised together with CurveValuesChanged when the values were not the ones
  // assumed. That one recalculates the simulations on the curve, and this one
  // those on the forecasts of its index.
  @OnEvent('CurvePublishedValuesApplied')
  async onCurvePublishedValuesApplied(
    payload: Record<string, unknown>,
  ): Promise<void> {
    const curveId = aggregateIdOf(payload);
    const { previousPublishedThrough } =
      curvePublishedValuesApplied.parse(payload);
    const result = await this.recalculateIndexUserForecastSimulations.execute(
      RecalculateIndexUserForecastSimulationsCommand.fromRequest({
        curveId,
        previousPublishedThrough,
      }),
    );
    if (result.isErr()) throw result.error;
    this.logger.log(
      `Requested ${result.value} calculation(s) on user forecasts for CurvePublishedValuesApplied curveId=${curveId}`,
    );
  }

  @OnEvent('UserIndexForecastStepsChanged')
  async onUserIndexForecastStepsChanged(
    payload: Record<string, unknown>,
  ): Promise<void> {
    const userForecastId = aggregateIdOf(payload);
    const result = await this.recalculateUserForecastSimulations.execute(
      RecalculateUserForecastSimulationsCommand.of(userForecastId),
    );
    if (result.isErr()) throw result.error;
    this.logger.log(
      `Requested ${result.value} calculation(s) for UserIndexForecastStepsChanged userForecastId=${userForecastId}`,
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
