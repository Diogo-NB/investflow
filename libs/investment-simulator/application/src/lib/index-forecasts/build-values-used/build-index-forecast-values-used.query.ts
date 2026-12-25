export class BuildIndexForecastValuesUsedQuery {
  private constructor(
    readonly viewerId: string,
    readonly forecastId: string,
  ) {}

  static of(
    viewerId: string,
    forecastId: string,
  ): BuildIndexForecastValuesUsedQuery {
    return new BuildIndexForecastValuesUsedQuery(viewerId, forecastId);
  }
}
