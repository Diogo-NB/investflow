import {
  EEconomicIndex,
  ForecastStep,
  IndexValue,
} from '@investflow/investment-simulator-domain';
import { CalendarDate } from '@investflow/shared-domain';
import {
  CreateUserIndexForecastCommandInput,
  ForecastStepCommandInput,
} from '../shared/user-index-forecast-command-input.type';

export class CreateUserIndexForecastCommand {
  private constructor(
    readonly ownerId: string,
    readonly index: EEconomicIndex,
    readonly name: string,
    readonly steps: readonly ForecastStep[],
  ) {}

  static fromRequest(
    ownerId: string,
    request: CreateUserIndexForecastCommandInput,
  ): CreateUserIndexForecastCommand {
    return new CreateUserIndexForecastCommand(
      ownerId,
      request.index,
      request.name,
      CreateUserIndexForecastCommand.toSteps(request.steps),
    );
  }

  static toSteps(steps: readonly ForecastStepCommandInput[]): ForecastStep[] {
    return steps.map(({ startDate, value }) =>
      ForecastStep.of(CalendarDate.of(startDate), IndexValue.of(value)),
    );
  }
}
