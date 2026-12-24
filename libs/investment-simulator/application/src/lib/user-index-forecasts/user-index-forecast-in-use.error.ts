import { AppError, EAppErrorCode } from '@investflow/shared-domain';

export class UserIndexForecastInUseError extends AppError {
  constructor(simulationCount: number) {
    super(
      simulationCount === 1
        ? 'Esta previsão é usada por 1 simulação. Escolha outra previsão nela antes de excluí-la.'
        : `Esta previsão é usada por ${simulationCount} simulações. Escolha outra previsão nelas antes de excluí-la.`,
      {
        code: EAppErrorCode.USER_INDEX_FORECAST_IN_USE,
        kind: 'conflict',
        metadata: { simulationCount },
      },
    );
  }
}
