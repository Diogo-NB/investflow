export interface InvestmentCommandInput {
  readonly principal: string;
  readonly investmentDate: string;
  // Without one, an index follows the market's forecast.
  readonly forecastId?: string | null;
}

export interface CreateSimulationCommandInput {
  readonly offerId: string;
  readonly investment: InvestmentCommandInput;
}

export interface EditSimulationCommandInput
  extends CreateSimulationCommandInput {
  readonly revision: number;
}

export interface SimulationIdCommandInput {
  readonly simulationId: string;
}
