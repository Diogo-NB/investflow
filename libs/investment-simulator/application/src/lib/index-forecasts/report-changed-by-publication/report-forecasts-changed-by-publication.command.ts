import { CalendarDate } from '@investflow/shared-domain';

export interface ReportForecastsChangedByPublicationCommandInput {
  readonly curveId: string;
  readonly previousPublishedThrough: string;
}

export class ReportForecastsChangedByPublicationCommand {
  private constructor(
    readonly curveId: string,
    readonly previousPublishedThrough: CalendarDate,
  ) {}

  static fromRequest({
    curveId,
    previousPublishedThrough,
  }: ReportForecastsChangedByPublicationCommandInput): ReportForecastsChangedByPublicationCommand {
    return new ReportForecastsChangedByPublicationCommand(
      curveId,
      CalendarDate.of(previousPublishedThrough),
    );
  }
}
