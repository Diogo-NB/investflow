import {
  CalendarDate,
  ConflictError,
  DomainError,
  EAppErrorCode,
} from '@investflow/shared-domain';

export class InvalidIndexHistoryError extends DomainError {
  constructor(reason: string) {
    super(reason, { code: EAppErrorCode.INVALID_INDEX_HISTORY });
  }
}

// A value was published after a period that has none.
export class IndexHistoryGapError extends DomainError {
  constructor(start: CalendarDate, end: CalendarDate) {
    super(
      start.equals(end)
        ? `Falta o valor de ${start.toPtBrString()}.`
        : `Faltam valores de ${start.toPtBrString()} a ${end.toPtBrString()}.`,
      {
        code: EAppErrorCode.INDEX_HISTORY_GAP,
        metadata: { start: start.toIsoString(), end: end.toIsoString() },
      },
    );
  }
}

export class IndexHistoryRevisionConflictError extends ConflictError {
  constructor(id: string, expectedRevision: number) {
    super(
      'Estes dados foram alterados em outro lugar. Recarregue e tente novamente.',
      {
        code: EAppErrorCode.INDEX_HISTORY_REVISION_CONFLICT,
        metadata: { id, expectedRevision },
      },
    );
  }
}
