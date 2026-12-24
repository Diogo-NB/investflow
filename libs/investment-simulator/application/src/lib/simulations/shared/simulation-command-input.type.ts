export interface InvestmentCommandInput {
  readonly principal: string;
  readonly investmentDate: string;
  // Without a curve or a forecast, an index follows the market. Never both.
  readonly curveId?: string | null;
  readonly userForecastId?: string | null;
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
