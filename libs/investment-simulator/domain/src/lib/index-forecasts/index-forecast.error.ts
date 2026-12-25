import {
  AppErrorMetadata,
  ConflictError,
  DomainError,
  EAppErrorCode,
} from '@investflow/shared-domain';

export class InvalidIndexForecastError extends DomainError {
  constructor(reason: string, metadata?: AppErrorMetadata) {
    super(reason, {
      code: EAppErrorCode.INVALID_INDEX_FORECAST,
      metadata,
    });
  }
}

export class IndexForecastRevisionConflictError extends ConflictError {
  constructor(id: string, expectedRevision: number) {
    super(
      'Estes dados foram alterados em outro lugar. Recarregue e tente novamente.',
      {
        code: EAppErrorCode.INDEX_FORECAST_REVISION_CONFLICT,
        metadata: { id, expectedRevision },
      },
    );
  }
}
