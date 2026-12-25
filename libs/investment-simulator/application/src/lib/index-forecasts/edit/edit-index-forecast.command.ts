import { ForecastStep } from '@investflow/investment-simulator-domain';
import { CreateIndexForecastCommand } from '../create/create-index-forecast.command';
import {
  EditIndexForecastCommandInput,
  IndexForecastIdCommandInput,
} from '../shared/index-forecast-command-input.type';

export class EditIndexForecastCommand {
  private constructor(
    readonly ownerId: string,
    readonly forecastId: string,
    readonly revision: number,
    readonly name?: string,
    readonly steps?: readonly ForecastStep[],
  ) {}

  static fromRequest(
    ownerId: string,
    params: IndexForecastIdCommandInput,
    request: EditIndexForecastCommandInput,
  ): EditIndexForecastCommand {
    return new EditIndexForecastCommand(
      ownerId,
      params.forecastId,
      request.revision,
      request.name,
      request.steps && CreateIndexForecastCommand.toSteps(request.steps),
    );
  }
}
