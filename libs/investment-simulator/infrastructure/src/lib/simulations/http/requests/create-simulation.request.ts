import { Type } from 'class-transformer';
import {
  IsDefined,
  IsObject,
  IsOptional,
  IsUUID,
  Validate,
  ValidateIf,
  ValidateNested,
  ValidatorConstraint,
  type ValidationArguments,
  type ValidatorConstraintInterface,
} from 'class-validator';
import { CreateSimulationCommandInput } from '@investflow/investment-simulator-application';
import { TitleTermsRequest } from '../../../offers/http/requests/create-offer.request';
import { InvestmentRequest } from './investment.request';

@ValidatorConstraint({ name: 'simulationTermsSource' })
class SimulationTermsSourceConstraint implements ValidatorConstraintInterface {
  validate(_: unknown, args: ValidationArguments): boolean {
    const { offerId, ownTerms, basedOnOfferId } =
      args.object as CreateSimulationRequest;
    return ownTerms === undefined
      ? offerId !== undefined && basedOnOfferId === undefined
      : offerId === undefined;
  }

  defaultMessage(): string {
    return 'Informe uma oferta ou termos próprios. A oferta de origem só pode acompanhar termos próprios.';
  }
}

export class CreateSimulationRequest implements CreateSimulationCommandInput {
  @ValidateIf((_: unknown, value: unknown) => value !== undefined)
  @IsUUID()
  offerId?: string;

  @ValidateIf((_: unknown, value: unknown) => value !== undefined)
  @IsObject()
  @ValidateNested()
  @Type(() => TitleTermsRequest)
  ownTerms?: TitleTermsRequest;

  @IsOptional()
  @IsUUID()
  basedOnOfferId?: string | null;

  @IsDefined()
  @Validate(SimulationTermsSourceConstraint)
  @ValidateNested()
  @Type(() => InvestmentRequest)
  investment!: InvestmentRequest;
}
