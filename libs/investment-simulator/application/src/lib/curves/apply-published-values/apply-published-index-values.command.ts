import {
  EEconomicIndex,
  IndexValue,
  PublishedCurveValue,
} from '@investflow/investment-simulator-domain';
import { CalendarDate } from '@investflow/shared-domain';

export interface ApplyPublishedIndexValuesCommandInput {
  readonly index: `${EEconomicIndex}`;
  readonly values: readonly {
    readonly referenceDate: string;
    readonly value: string;
  }[];
}

export class ApplyPublishedIndexValuesCommand {
  private constructor(
    readonly index: EEconomicIndex,
    readonly values: readonly PublishedCurveValue[],
  ) {}

  static fromRequest(
    request: ApplyPublishedIndexValuesCommandInput,
  ): ApplyPublishedIndexValuesCommand {
    return new ApplyPublishedIndexValuesCommand(
      EEconomicIndex[request.index],
      request.values.map(({ referenceDate, value }) => ({
        referenceDate: CalendarDate.of(referenceDate),
        value: IndexValue.of(value),
      })),
    );
  }
}
