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

export class IndexForecastReadOnlyError extends DomainError {
  constructor(id: string) {
    super(
      'A previsão do mercado não pode ser alterada. Crie a sua para usar outros valores.',
      {
        code: EAppErrorCode.INDEX_FORECAST_READ_ONLY,
        kind: 'forbidden',
        metadata: { id },
      },
    );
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
