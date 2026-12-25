export class RequestForecastPublicationChecksCommand {
  private constructor(readonly indexHistoryId: string) {}

  static of(indexHistoryId: string): RequestForecastPublicationChecksCommand {
    return new RequestForecastPublicationChecksCommand(indexHistoryId);
  }
}
