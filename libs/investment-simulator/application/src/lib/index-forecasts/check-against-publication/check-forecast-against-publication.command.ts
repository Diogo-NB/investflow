export class CheckForecastAgainstPublicationCommand {
  private constructor(readonly forecastId: string) {}

  static of(forecastId: string): CheckForecastAgainstPublicationCommand {
    return new CheckForecastAgainstPublicationCommand(forecastId);
  }
}
