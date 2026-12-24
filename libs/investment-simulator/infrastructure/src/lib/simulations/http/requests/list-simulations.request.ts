import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  RemunerationCodec,
  type RemunerationKind,
} from '@investflow/investment-simulator-application';
import {
  ESimulationCalculationStatus,
  ETitleType,
} from '@investflow/investment-simulator-domain';
import { ListSimulationsQuery } from '../../queries/list-simulations.query-handler';

export class ListSimulationsRequest
  implements Omit<ListSimulationsQuery, 'ownerId'>
{
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(21474836)
  page = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize = 20;

  @IsOptional()
  @IsUUID()
  offerId?: string;

  @IsOptional()
  @IsUUID()
  curveId?: string;

  @IsOptional()
  @IsUUID()
  userForecastId?: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() || undefined : value,
  )
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @IsUUID()
  investmentPlanId?: string;

  @IsOptional()
  @IsEnum(ETitleType)
  titleType?: ETitleType;

  @IsOptional()
  @IsIn(RemunerationCodec.KINDS)
  remunerationKind?: RemunerationKind;

  @IsOptional()
  @IsEnum(ESimulationCalculationStatus)
  calculationStatus?: ESimulationCalculationStatus;

  @IsOptional()
  @IsIn(['netAnnualReturn'])
  sort?: 'netAnnualReturn';
}
