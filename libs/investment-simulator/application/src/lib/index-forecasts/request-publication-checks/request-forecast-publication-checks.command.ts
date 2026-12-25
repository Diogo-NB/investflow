export class RequestForecastPublicationChecksCommand {
  private constructor(readonly curveId: string) {}

  static of(curveId: string): RequestForecastPublicationChecksCommand {
    return new RequestForecastPublicationChecksCommand(curveId);
  }
}
