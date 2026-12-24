import { Injectable } from '@nestjs/common';
import {
  ApplyIndexForecastSurveyCommand,
  ApplyIndexForecastSurveyUseCase,
  ApplyPublishedIndexValuesCommand,
  ApplyPublishedIndexValuesUseCase,
} from '@investflow/investment-simulator-application';
import type { EEconomicIndex } from '@investflow/investment-simulator-domain';
import {
  INDEX_FORECAST_SURVEY_IMPORTED,
  IndexForecastSurveyImportedContract,
  PUBLISHED_INDEX_VALUES_IMPORTED,
  PublishedIndexValuesImportedContract,
} from '@investflow/market-data-contracts';
import { OnEvent } from '@investflow/shared-infrastructure';
import { z } from 'zod';

const publishedIndexValuesImported = z.object({
  index: z.enum(['CDI', 'SELIC', 'SELIC_TARGET', 'USD_PTAX_SELL', 'IPCA']),
  values: z.array(
    z.object({ referenceDate: z.iso.date(), value: z.string().min(1) }),
  ),
}) satisfies z.ZodType<
  Pick<PublishedIndexValuesImportedContract, 'index' | 'values'>
>;

const indexForecastSurveyImported = z.object({
  index: z.enum(['IPCA', 'SELIC_TARGET']),
  surveyDate: z.iso.date(),
  medians: z.array(
    z.object({
      startDate: z.iso.date(),
      endDate: z.iso.date(),
      value: z.string().min(1),
    }),
  ),
}) satisfies z.ZodType<
  Pick<IndexForecastSurveyImportedContract, 'index' | 'surveyDate' | 'medians'>
>;

// Keeps one system curve up to date. Each curve has a consumer of its own on
// the same queue, so a message changes one curve per transaction, and one that
// fails is retried only for its curve.
//
// Throwing leaves the message in the queue, which retries it and finally
// dead-letters it. A missing curve also throws: its absence is a deployment
// fault, and the dead-letter queue is where it shows.
@Injectable()
export abstract class SystemCurveConsumer {
  protected abstract readonly curveIndex: `${EEconomicIndex}`;
  // The index whose survey is the curve's forecast. The market is asked for the
  // target SELIC, never for the CDI or the effective SELIC.
  protected abstract readonly surveyedIndex: IndexForecastSurveyImportedContract['index'];

  constructor(
    private readonly applyPublishedIndexValues: ApplyPublishedIndexValuesUseCase,
    private readonly applyIndexForecastSurvey: ApplyIndexForecastSurveyUseCase,
  ) {}

  @OnEvent(PUBLISHED_INDEX_VALUES_IMPORTED)
  async onPublishedIndexValuesImported(payload: unknown): Promise<void> {
    const { index, values } = publishedIndexValuesImported.parse(payload);
    if (index !== this.curveIndex) return;

    const result = await this.applyPublishedIndexValues.execute(
      ApplyPublishedIndexValuesCommand.fromRequest({
        index: this.curveIndex,
        values,
      }),
    );
    if (result.isErr()) throw result.error;
  }

  // A survey that arrives before the last published month fails with a gap and
  // is retried until that month does.
  @OnEvent(INDEX_FORECAST_SURVEY_IMPORTED)
  async onIndexForecastSurveyImported(payload: unknown): Promise<void> {
    const { index, ...survey } = indexForecastSurveyImported.parse(payload);
    if (index !== this.surveyedIndex) return;

    const result = await this.applyIndexForecastSurvey.execute(
      ApplyIndexForecastSurveyCommand.fromRequest({
        index: this.curveIndex,
        ...survey,
      }),
    );
    if (result.isErr()) throw result.error;
  }
}

@Injectable()
export class CdiCurveConsumer extends SystemCurveConsumer {
  protected readonly curveIndex = 'CDI';
  protected readonly surveyedIndex = 'SELIC_TARGET';
}

@Injectable()
export class SelicCurveConsumer extends SystemCurveConsumer {
  protected readonly curveIndex = 'SELIC';
  protected readonly surveyedIndex = 'SELIC_TARGET';
}

@Injectable()
export class IpcaCurveConsumer extends SystemCurveConsumer {
  protected readonly curveIndex = 'IPCA';
  protected readonly surveyedIndex = 'IPCA';
}
