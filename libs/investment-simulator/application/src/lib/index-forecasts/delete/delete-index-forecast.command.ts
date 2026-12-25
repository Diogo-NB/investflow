import { IndexForecastIdCommandInput } from '../shared/index-forecast-command-input.type';

export class DeleteIndexForecastCommand {
  private constructor(
    readonly ownerId: string,
    readonly forecastId: string,
  ) {}

  static fromRequest(
    ownerId: string,
    params: IndexForecastIdCommandInput,
  ): DeleteIndexForecastCommand {
    return new DeleteIndexForecastCommand(ownerId, params.forecastId);
  }
}
