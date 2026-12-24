import { ForecastStep } from '@investflow/investment-simulator-domain';
import { CreateUserIndexForecastCommand } from '../create/create-user-index-forecast.command';
import {
  EditUserIndexForecastCommandInput,
  UserIndexForecastIdCommandInput,
} from '../shared/user-index-forecast-command-input.type';

export class EditUserIndexForecastCommand {
  private constructor(
    readonly ownerId: string,
    readonly userForecastId: string,
    readonly revision: number,
    readonly name?: string,
    readonly steps?: readonly ForecastStep[],
  ) {}

  static fromRequest(
    ownerId: string,
    params: UserIndexForecastIdCommandInput,
    request: EditUserIndexForecastCommandInput,
  ): EditUserIndexForecastCommand {
    return new EditUserIndexForecastCommand(
      ownerId,
      params.userForecastId,
      request.revision,
      request.name,
      request.steps && CreateUserIndexForecastCommand.toSteps(request.steps),
    );
  }
}
