import { Transform } from 'class-transformer';
import { IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { MoveOfferToCatalogCommandInput } from '@investflow/investment-simulator-application';

export class MoveOfferToCatalogRequest
  implements MoveOfferToCatalogCommandInput
{
  @IsInt()
  @Min(1)
  revision!: number;

  // Omitting it keeps the name the terms have; null clears it.
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string | null;
}
