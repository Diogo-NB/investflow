import { AppError, EAppErrorCode } from '@investflow/shared-domain';

export class EconomicIndexQueryError extends AppError {
  constructor(cause: unknown) {
    super('Não foi possível carregar os índices.', {
      code: EAppErrorCode.ECONOMIC_INDEX_QUERY_FAILED,
      kind: 'infrastructure',
      cause,
    });
  }
}
