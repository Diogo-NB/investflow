import {
  ConflictError,
  DomainError,
  EAppErrorCode,
} from '@investflow/shared-domain';
import type { ETitleType } from './title-type.enum';

export class OfferRevisionConflictError extends ConflictError {
  constructor(id: string, expectedRevision: number) {
    super(
      'Estes dados foram alterados em outro lugar. Recarregue e tente novamente.',
      {
        code: EAppErrorCode.OFFER_REVISION_CONFLICT,
        metadata: { id, expectedRevision },
      },
    );
  }
}

export class OfferRemunerationNotAllowedError extends DomainError {
  constructor(titleType: ETitleType) {
    super('Este título não é vendido com esta remuneração.', {
      code: EAppErrorCode.OFFER_REMUNERATION_NOT_ALLOWED,
      metadata: { titleType },
    });
  }
}

export class OfferMaturityDayNotAllowedError extends DomainError {
  constructor(titleType: ETitleType, maturityDay: number) {
    super(`Este título vence sempre no dia ${maturityDay}.`, {
      code: EAppErrorCode.OFFER_MATURITY_DAY_NOT_ALLOWED,
      metadata: { titleType, maturityDay },
    });
  }
}

export class OfferRedemptionNotAllowedError extends DomainError {
  constructor(titleType: ETitleType) {
    super('Este título não tem esta liquidez.', {
      code: EAppErrorCode.OFFER_REDEMPTION_NOT_ALLOWED,
      metadata: { titleType },
    });
  }
}

export class OfferReadOnlyError extends DomainError {
  constructor(id: string) {
    super(
      'Ofertas do sistema não podem ser alteradas. Duplique a oferta para editá-la.',
      {
        code: EAppErrorCode.OFFER_READ_ONLY,
        kind: 'forbidden',
        metadata: { id },
      },
    );
  }
}
