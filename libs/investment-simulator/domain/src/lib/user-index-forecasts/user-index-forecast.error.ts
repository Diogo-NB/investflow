import {
  AppErrorMetadata,
  ConflictError,
  DomainError,
  EAppErrorCode,
} from '@investflow/shared-domain';

export class InvalidUserIndexForecastError extends DomainError {
  constructor(reason: string, metadata?: AppErrorMetadata) {
    super(reason, {
      code: EAppErrorCode.INVALID_USER_INDEX_FORECAST,
      metadata,
    });
  }
}

export class UserIndexForecastRevisionConflictError extends ConflictError {
  constructor(id: string, expectedRevision: number) {
    super(
      'Estes dados foram alterados em outro lugar. Recarregue e tente novamente.',
      {
        code: EAppErrorCode.USER_INDEX_FORECAST_REVISION_CONFLICT,
        metadata: { id, expectedRevision },
      },
    );
  }
}
