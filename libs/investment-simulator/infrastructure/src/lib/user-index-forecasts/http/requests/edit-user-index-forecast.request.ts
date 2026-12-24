import { Type } from 'class-transformer';
import {
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { EditUserIndexForecastCommandInput } from '@investflow/investment-simulator-application';
import { ForecastStepRequest } from './forecast-step.request';

export class EditUserIndexForecastRequest
  implements EditUserIndexForecastCommandInput
{
  @IsInt()
  @Min(1)
  revision!: number;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ForecastStepRequest)
  steps?: ForecastStepRequest[];
}
