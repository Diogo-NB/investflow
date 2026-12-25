import type { CreateOfferCommandInput } from '../../offers/shared/offer-command-input.type';

export type OwnTermsCommandInput = Omit<CreateOfferCommandInput, 'name'>;

export interface InvestmentCommandInput {
  readonly principal: string;
  readonly investmentDate: string;
  // Without one, an index follows the market's forecast.
  readonly forecastId?: string | null;
}

export interface CreateSimulationCommandInput {
  readonly offerId?: string;
  readonly ownTerms?: OwnTermsCommandInput;
  readonly basedOnOfferId?: string | null;
  readonly investment: InvestmentCommandInput;
}

export interface EditSimulationCommandInput
  extends CreateSimulationCommandInput {
  readonly revision: number;
}

export interface SimulationIdCommandInput {
  readonly simulationId: string;
}
