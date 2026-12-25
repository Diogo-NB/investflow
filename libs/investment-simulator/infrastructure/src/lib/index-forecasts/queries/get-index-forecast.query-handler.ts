import { Injectable } from '@nestjs/common';
import {
  BuildIndexForecastValuesUsedQuery,
  BuildIndexForecastValuesUsedUseCase,
} from '@investflow/investment-simulator-application';
import {
  IndexValueInterval,
  INDEX_VALUE_CONVENTIONS,
  IndexValuesUsed,
} from '@investflow/investment-simulator-domain';
import { QueryHandler } from '@investflow/shared-application';
import { AppError, CalendarDate, Result } from '@investflow/shared-domain';
import {
  type ForecastSurveyOutput,
  type IndexForecastOrigin,
  toAppliedSurveyOutput,
} from './index-forecast-projection';

export interface GetIndexForecastQuery {
  readonly viewerId: string;
  readonly forecastId: string;
}

export interface IndexValueIntervalItem {
  readonly startDate: string;
  readonly endDate: string;
  readonly value: string;
}

export interface GetIndexForecastOutput {
  readonly id: string;
  readonly index: 'CDI' | 'SELIC' | 'IPCA';
  readonly name: string;
  // SYSTEM for the market's, which nobody can change.
  readonly origin: IndexForecastOrigin;
  readonly revision: number;
  // The market survey it came from; null on a user's, and before the first one.
  readonly survey: ForecastSurveyOutput | null;
  readonly steps: readonly {
    readonly startDate: string;
    readonly value: string;
  }[];
  // What a calculation on this forecast reads now.
  readonly valuesUsed: {
    readonly publishedThrough: string;
    readonly published: readonly IndexValueIntervalItem[];
    // The last published value, over the dates until the first change expected.
    readonly repeated: IndexValueIntervalItem | null;
    // The last one ends with the market's survey, and has no end on a user's
    // forecast.
    readonly expected: readonly {
      readonly startDate: string;
      readonly endDate: string | null;
      readonly value: string;
    }[];
  };
  // The value of every later date, and what it amounts to in a year.
  readonly heldValue: {
    readonly value: string;
    readonly annualEquivalent: string;
  };
}

@Injectable()
export class GetIndexForecastQueryHandler
  implements QueryHandler<GetIndexForecastQuery, GetIndexForecastOutput>
{
  constructor(
    private readonly buildValuesUsed: BuildIndexForecastValuesUsedUseCase,
  ) {}

  async execute({
    viewerId,
    forecastId,
  }: GetIndexForecastQuery): Promise<Result<GetIndexForecastOutput, AppError>> {
    const built = await this.buildValuesUsed.execute(
      BuildIndexForecastValuesUsedQuery.of(viewerId, forecastId),
    );
    if (built.isErr()) return built;
    const { forecast, valuesUsed } = built.value;
    return Result.ok({
      id: forecast.id,
      index: forecast.index,
      name: forecast.name,
      origin: forecast.ownerId ? 'OWN' : 'SYSTEM',
      revision: forecast.revision,
      survey: toAppliedSurveyOutput(forecast.survey),
      steps: forecast.steps.map(({ startDate, value }) => ({
        startDate: startDate.toIsoString(),
        value: value.value.toFixed(),
      })),
      valuesUsed: toValuesUsed(valuesUsed, forecast.survey?.endDate ?? null),
      heldValue: {
        value: valuesUsed.lastValue.value.toFixed(),
        annualEquivalent: INDEX_VALUE_CONVENTIONS[valuesUsed.index]
          .annualEquivalentOf(valuesUsed.lastValue)
          .toFixed(),
      },
    });
  }
}

function toValuesUsed(
  valuesUsed: IndexValuesUsed,
  surveyEndDate: CalendarDate | null,
): GetIndexForecastOutput['valuesUsed'] {
  const { published, repeated, expected } = valuesUsed;
  const expectedThrough = valuesUsed.expectedThrough(surveyEndDate);
  return {
    publishedThrough: published[published.length - 1].range.end.toIsoString(),
    published: published.map(toIntervalItem),
    repeated: repeated && toIntervalItem(repeated),
    expected: expected.map((interval, i) => ({
      ...toIntervalItem(interval),
      ...(i === expected.length - 1
        ? { endDate: expectedThrough?.toIsoString() ?? null }
        : {}),
    })),
  };
}

function toIntervalItem({
  range,
  value,
}: IndexValueInterval): IndexValueIntervalItem {
  return {
    startDate: range.start.toIsoString(),
    endDate: range.end.toIsoString(),
    value: value.value.toFixed(),
  };
}
