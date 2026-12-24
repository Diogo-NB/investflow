import { UserIndexForecastIdCommandInput } from '@investflow/investment-simulator-application';
import { IsUUID } from 'class-validator';

export class UserIndexForecastIdRequest
  implements UserIndexForecastIdCommandInput
{
  @IsUUID()
  userForecastId!: string;
}
