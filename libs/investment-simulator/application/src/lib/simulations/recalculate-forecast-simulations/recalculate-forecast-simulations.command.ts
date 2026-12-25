export class RecalculateForecastSimulationsCommand {
  private constructor(readonly forecastId: string) {}

  static of(forecastId: string): RecalculateForecastSimulationsCommand {
    return new RecalculateForecastSimulationsCommand(forecastId);
  }
}
