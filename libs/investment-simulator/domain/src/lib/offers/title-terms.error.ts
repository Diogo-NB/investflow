import { DomainError, EAppErrorCode } from '@investflow/shared-domain';
import type { ETitleType } from './title-type.enum';

export class TitleRemunerationNotAllowedError extends DomainError {
  constructor(titleType: ETitleType) {
    super('Este título não é vendido com esta remuneração.', {
      code: EAppErrorCode.TITLE_REMUNERATION_NOT_ALLOWED,
      metadata: { titleType },
    });
  }
}

export class TitleMaturityDayNotAllowedError extends DomainError {
  constructor(titleType: ETitleType, maturityDay: number) {
    super(`Este título vence sempre no dia ${maturityDay}.`, {
      code: EAppErrorCode.TITLE_MATURITY_DAY_NOT_ALLOWED,
      metadata: { titleType, maturityDay },
    });
  }
}

export class TitleRedemptionNotAllowedError extends DomainError {
  constructor(titleType: ETitleType) {
    super('Este título não tem esta liquidez.', {
      code: EAppErrorCode.TITLE_REDEMPTION_NOT_ALLOWED,
      metadata: { titleType },
    });
  }
}

export type TitleTermsNotAllowedError =
  | TitleRemunerationNotAllowedError
  | TitleMaturityDayNotAllowedError
  | TitleRedemptionNotAllowedError;
