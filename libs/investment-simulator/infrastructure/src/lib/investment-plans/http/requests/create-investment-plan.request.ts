import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { CreateInvestmentPlanCommandInput } from '@investflow/investment-simulator-application';
import { InvestmentPlan } from '@investflow/investment-simulator-domain';

export class CreateInvestmentPlanRequest
  implements CreateInvestmentPlanCommandInput
{
  @IsString()
  @MaxLength(100)
  name!: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(InvestmentPlan.SIMULATION_LIMIT)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  simulationIds?: string[];
}
