export interface InvestmentCommandInput {
  readonly principal: string;
  readonly investmentDate: string;
  // Without either, an index follows the market's forecast. Never both.
  readonly forecastId?: string | null;
  readonly curveId?: string | null;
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
