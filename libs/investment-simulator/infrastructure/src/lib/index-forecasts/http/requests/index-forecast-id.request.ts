import { IndexForecastIdCommandInput } from '@investflow/investment-simulator-application';
import { IsUUID } from 'class-validator';

export class IndexForecastIdRequest implements IndexForecastIdCommandInput {
  @IsUUID()
  forecastId!: string;
}
