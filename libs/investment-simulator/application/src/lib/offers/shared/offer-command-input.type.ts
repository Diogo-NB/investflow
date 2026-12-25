import { ETitleType } from '@investflow/investment-simulator-domain';
import type { EncodedRemuneration } from './remuneration-codec';

export type RedemptionTermsCommandInput = {
  readonly kind: 'AT_MATURITY' | 'DAILY';
};

export interface CreateOfferCommandInput {
  readonly titleType: ETitleType;
  readonly name?: string | null;
  readonly issuerName?: string | null;
  readonly maturityDate: string;
  readonly redemptionTerms: RedemptionTermsCommandInput;
  readonly remunerationTerms: EncodedRemuneration;
}

export interface CreateSimulationScopedOfferCommandInput
  extends CreateOfferCommandInput {
  readonly basedOnOfferId?: string | null;
}

export interface MoveOfferToCatalogCommandInput {
  readonly revision: number;
  readonly name?: string | null;
}

export interface EditOfferCommandInput {
  readonly titleType?: ETitleType;
  readonly revision: number;
  readonly name?: string | null;
  readonly issuerName?: string | null;
  readonly maturityDate?: string;
  readonly redemptionTerms?: RedemptionTermsCommandInput;
  readonly remunerationTerms?: EncodedRemuneration;
}

export interface OfferIdCommandInput {
  readonly offerId: string;
}
