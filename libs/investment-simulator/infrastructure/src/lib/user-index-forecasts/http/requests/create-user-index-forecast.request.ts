import { Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { CreateUserIndexForecastCommandInput } from '@investflow/investment-simulator-application';
import { EEconomicIndex } from '@investflow/investment-simulator-domain';
import { ForecastStepRequest } from './forecast-step.request';

export class CreateUserIndexForecastRequest
  implements CreateUserIndexForecastCommandInput
{
  @IsEnum(EEconomicIndex)
  index!: EEconomicIndex;

  @IsString()
  @MaxLength(100)
  name!: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ForecastStepRequest)
  steps!: ForecastStepRequest[];
}
