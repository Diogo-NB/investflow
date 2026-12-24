import {
  EEconomicIndex,
  IndexValue,
  SurveyedIndexMedian,
} from '@investflow/investment-simulator-domain';
import { CalendarDate, CalendarDateRange } from '@investflow/shared-domain';

export interface ApplyIndexForecastSurveyCommandInput {
  readonly index: `${EEconomicIndex}`;
  readonly surveyDate: string;
  readonly medians: readonly {
    readonly startDate: string;
    readonly endDate: string;
    readonly value: string;
  }[];
}

export class ApplyIndexForecastSurveyCommand {
  private constructor(
    readonly index: EEconomicIndex,
    readonly surveyDate: CalendarDate,
    readonly medians: readonly SurveyedIndexMedian[],
  ) {}

  static fromRequest(
    request: ApplyIndexForecastSurveyCommandInput,
  ): ApplyIndexForecastSurveyCommand {
    return new ApplyIndexForecastSurveyCommand(
      EEconomicIndex[request.index],
      CalendarDate.of(request.surveyDate),
      request.medians.map(({ startDate, endDate, value }) => ({
        period: CalendarDateRange.of(
          CalendarDate.of(startDate),
          CalendarDate.of(endDate),
        ),
        value: IndexValue.of(value),
      })),
    );
  }
}
