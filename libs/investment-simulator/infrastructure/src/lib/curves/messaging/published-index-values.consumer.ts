import { Injectable } from '@nestjs/common';
import {
  ApplyIndexForecastSurveyCommand,
  ApplyIndexForecastSurveyUseCase,
  ApplyPublishedIndexValuesCommand,
  ApplyPublishedIndexValuesUseCase,
} from '@investflow/investment-simulator-application';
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
  index: z.enum(['IPCA']),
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

// Throwing leaves the message in the queue, which retries it and finally
// dead-letters it. A missing curve also throws: its absence is a deployment
// fault, and the dead-letter queue is where it shows.
@Injectable()
export class PublishedIndexValuesConsumer {
  constructor(
    private readonly applyPublishedIndexValues: ApplyPublishedIndexValuesUseCase,
    private readonly applyIndexForecastSurvey: ApplyIndexForecastSurveyUseCase,
  ) {}

  @OnEvent(PUBLISHED_INDEX_VALUES_IMPORTED)
  async onPublishedIndexValuesImported(payload: unknown): Promise<void> {
    const { index, values } = publishedIndexValuesImported.parse(payload);
    // These feed no curve.
    if (index === 'SELIC_TARGET' || index === 'USD_PTAX_SELL') return;

    const result = await this.applyPublishedIndexValues.execute(
      ApplyPublishedIndexValuesCommand.fromRequest({ index, values }),
    );
    if (result.isErr()) throw result.error;
  }

  // A survey that arrives before the last published month fails with a gap and
  // is retried until that month does.
  @OnEvent(INDEX_FORECAST_SURVEY_IMPORTED)
  async onIndexForecastSurveyImported(payload: unknown): Promise<void> {
    const result = await this.applyIndexForecastSurvey.execute(
      ApplyIndexForecastSurveyCommand.fromRequest(
        indexForecastSurveyImported.parse(payload),
      ),
    );
    if (result.isErr()) throw result.error;
  }
}
