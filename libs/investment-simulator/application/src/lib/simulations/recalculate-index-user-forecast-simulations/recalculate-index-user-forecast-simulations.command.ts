import { CalendarDate } from '@investflow/shared-domain';

export interface RecalculateIndexUserForecastSimulationsCommandInput {
  readonly curveId: string;
  readonly previousPublishedThrough: string;
}

export class RecalculateIndexUserForecastSimulationsCommand {
  private constructor(
    readonly curveId: string,
    readonly previousPublishedThrough: CalendarDate,
  ) {}

  static fromRequest({
    curveId,
    previousPublishedThrough,
  }: RecalculateIndexUserForecastSimulationsCommandInput): RecalculateIndexUserForecastSimulationsCommand {
    return new RecalculateIndexUserForecastSimulationsCommand(
      curveId,
      CalendarDate.of(previousPublishedThrough),
    );
  }
}
