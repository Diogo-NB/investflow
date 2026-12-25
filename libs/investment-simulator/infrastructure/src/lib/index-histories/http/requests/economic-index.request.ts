import { IsEnum } from 'class-validator';
import { EEconomicIndex } from '@investflow/investment-simulator-domain';

export class EconomicIndexRequest {
  @IsEnum(EEconomicIndex)
  index!: EEconomicIndex;
}
