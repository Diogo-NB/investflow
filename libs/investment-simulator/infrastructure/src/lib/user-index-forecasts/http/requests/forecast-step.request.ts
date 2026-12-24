import { IsNumberString } from 'class-validator';
import { ForecastStepCommandInput } from '@investflow/investment-simulator-application';
import { IsCalendarDate } from '@investflow/shared-infrastructure';

export class ForecastStepRequest implements ForecastStepCommandInput {
  @IsCalendarDate()
  startDate!: string;

  @IsNumberString({ no_symbols: false })
  value!: string;
}
