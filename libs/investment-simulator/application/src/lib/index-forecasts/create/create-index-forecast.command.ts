import {
  EEconomicIndex,
  ForecastStep,
  IndexValue,
} from '@investflow/investment-simulator-domain';
import { CalendarDate } from '@investflow/shared-domain';
import {
  CreateIndexForecastCommandInput,
  ForecastStepCommandInput,
} from '../shared/index-forecast-command-input.type';

export class CreateIndexForecastCommand {
  private constructor(
    readonly ownerId: string,
    readonly index: EEconomicIndex,
    readonly name: string,
    readonly steps: readonly ForecastStep[],
  ) {}

  static fromRequest(
    ownerId: string,
    request: CreateIndexForecastCommandInput,
  ): CreateIndexForecastCommand {
    return new CreateIndexForecastCommand(
      ownerId,
      request.index,
      request.name,
      CreateIndexForecastCommand.toSteps(request.steps),
    );
  }

  static toSteps(steps: readonly ForecastStepCommandInput[]): ForecastStep[] {
    return steps.map(({ startDate, value }) =>
      ForecastStep.of(CalendarDate.of(startDate), IndexValue.of(value)),
    );
  }
}
