import { UserIndexForecastIdCommandInput } from '../shared/user-index-forecast-command-input.type';

export class DeleteUserIndexForecastCommand {
  private constructor(
    readonly ownerId: string,
    readonly userForecastId: string,
  ) {}

  static fromRequest(
    ownerId: string,
    params: UserIndexForecastIdCommandInput,
  ): DeleteUserIndexForecastCommand {
    return new DeleteUserIndexForecastCommand(ownerId, params.userForecastId);
  }
}
