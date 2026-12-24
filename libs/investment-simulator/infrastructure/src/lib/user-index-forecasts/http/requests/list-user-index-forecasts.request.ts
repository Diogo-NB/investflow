import { IsEnum, IsOptional } from 'class-validator';
import { EEconomicIndex } from '@investflow/investment-simulator-domain';

export class ListUserIndexForecastsRequest {
  @IsOptional()
  @IsEnum(EEconomicIndex)
  index?: EEconomicIndex;
}
