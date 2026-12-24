export class RecalculateUserForecastSimulationsCommand {
  private constructor(readonly userForecastId: string) {}

  static of(userForecastId: string): RecalculateUserForecastSimulationsCommand {
    return new RecalculateUserForecastSimulationsCommand(userForecastId);
  }
}
