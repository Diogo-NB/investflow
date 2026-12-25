import { Injectable } from '@nestjs/common';
import {
  ApplyIndexForecastSurveyCommand,
  ApplyIndexForecastSurveyCommandInput,
  ApplyIndexForecastSurveyUseCase,
  ApplyPublishedIndexValuesCommand,
  ApplyPublishedIndexValuesUseCase,
} from '@investflow/investment-simulator-application';
import {
  EEconomicIndex,
  INDEX_FOLLOWING_SURVEY_OF,
  type IndexForecastSurveyApplied,
} from '@investflow/investment-simulator-domain';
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

const forecastSurvey = z.object({
  surveyDate: z.iso.date(),
  medians: z.array(
    z.object({
      startDate: z.iso.date(),
      endDate: z.iso.date(),
      value: z.string().min(1),
    }),
  ),
});

const indexForecastSurveyImported = forecastSurvey.extend({
  index: z.enum(['IPCA', 'SELIC_TARGET']),
}) satisfies z.ZodType<
  Pick<IndexForecastSurveyImportedContract, 'index' | 'surveyDate' | 'medians'>
>;

const indexForecastSurveyApplied = forecastSurvey.extend({
  index: z.enum(['CDI', 'SELIC', 'IPCA']),
}) satisfies z.ZodType<
  Pick<IndexForecastSurveyApplied, 'index' | 'surveyDate' | 'medians'>
>;

// Throwing leaves the message in the queue, which retries it and finally
// dead-letters it. A missing history or forecast also throws: its absence is a deployment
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
    // No remuneration follows these.
    if (index === 'SELIC_TARGET' || index === 'USD_PTAX_SELL') return;

    const result = await this.applyPublishedIndexValues.execute(
      ApplyPublishedIndexValuesCommand.fromRequest({ index, values }),
    );
    if (result.isErr()) throw result.error;
  }

  @OnEvent(INDEX_FORECAST_SURVEY_IMPORTED)
  async onIndexForecastSurveyImported(payload: unknown): Promise<void> {
    const { index, ...survey } = indexForecastSurveyImported.parse(payload);
    await this.applySurvey({
      ...survey,
      index: index === 'SELIC_TARGET' ? 'SELIC' : index,
    });
  }

  @OnEvent('IndexForecastSurveyApplied')
  async onIndexForecastSurveyApplied(payload: unknown): Promise<void> {
    const { index, ...survey } = indexForecastSurveyApplied.parse(payload);
    const following = INDEX_FOLLOWING_SURVEY_OF[EEconomicIndex[index]];
    if (!following) return;

    await this.applySurvey({ ...survey, index: following });
  }

  private async applySurvey(
    survey: ApplyIndexForecastSurveyCommandInput,
  ): Promise<void> {
    const result = await this.applyIndexForecastSurvey.execute(
      ApplyIndexForecastSurveyCommand.fromRequest(survey),
    );
    if (result.isErr()) throw result.error;
  }
}
