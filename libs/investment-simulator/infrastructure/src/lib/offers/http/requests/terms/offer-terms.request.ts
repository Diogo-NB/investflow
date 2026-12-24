import {
  EncodedRemuneration,
  RedemptionTermsCommandInput,
  RemunerationCodec,
  type RemunerationKind,
} from '@investflow/investment-simulator-application';
import { IsIn, IsString } from 'class-validator';

const REDEMPTION_KINDS = ['AT_MATURITY', 'DAILY'] as const;

export class RedemptionTermsRequest implements RedemptionTermsCommandInput {
  @IsIn(REDEMPTION_KINDS)
  kind!: RedemptionTermsCommandInput['kind'];
}

export class RemunerationTermsRequest implements EncodedRemuneration {
  @IsIn(RemunerationCodec.KINDS)
  kind!: RemunerationKind;

  @IsString()
  rate!: string;
}
