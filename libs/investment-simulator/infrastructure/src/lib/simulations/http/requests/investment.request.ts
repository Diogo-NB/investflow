import {
  IsNumberString,
  IsOptional,
  IsUUID,
  Validate,
  ValidationArguments,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';
import { InvestmentCommandInput } from '@investflow/investment-simulator-application';
import { IsCalendarDate } from '@investflow/shared-infrastructure';

@ValidatorConstraint({ name: 'isWithoutCurve' })
class IsWithoutCurve implements ValidatorConstraintInterface {
  validate(_: unknown, { object }: ValidationArguments): boolean {
    return !(object as InvestmentRequest).curveId;
  }

  defaultMessage(): string {
    return 'userForecastId and curveId must not be sent together';
  }
}

// With neither a curve nor a forecast, an index follows the market.
export class InvestmentRequest implements InvestmentCommandInput {
  @IsNumberString({ no_symbols: false })
  principal!: string;

  @IsCalendarDate()
  investmentDate!: string;

  @IsOptional()
  @IsUUID()
  curveId?: string | null;

  @IsOptional()
  @IsUUID()
  @Validate(IsWithoutCurve)
  userForecastId?: string | null;
}
