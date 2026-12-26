import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  ValidateIf,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { ETitleType } from '@investflow/investment-simulator-domain';
import { EditOfferCommandInput } from '@investflow/investment-simulator-application';
import { IsCalendarDate } from '@investflow/shared-infrastructure';
import {
  RedemptionTermsRequest,
  RemunerationTermsRequest,
} from './terms/offer-terms.request';

export class EditOfferRequest implements EditOfferCommandInput {
  @IsInt()
  @Min(1)
  revision!: number;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsEnum(ETitleType)
  titleType?: ETitleType;

  // Null clears the name; omitting it keeps the current one.
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string | null;

  // Null clears the issuer; omitting it keeps the current one.
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  @IsOptional()
  @IsString()
  @MaxLength(100)
  issuerName?: string | null;

  @IsOptional()
  @IsCalendarDate()
  maturityDate?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => RedemptionTermsRequest)
  redemptionTerms?: RedemptionTermsRequest;

  @IsOptional()
  @ValidateNested()
  @Type(() => RemunerationTermsRequest)
  remunerationTerms?: RemunerationTermsRequest;
}
