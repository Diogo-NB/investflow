import { DomainError, EAppErrorCode } from '@investflow/shared-domain';
import type { CopomMeeting } from './copom-meeting.vo';

export class InvalidCopomMeetingError extends DomainError {
  constructor(number: number, year: number, meetingsPerYear: number) {
    super(`As reuniões do Copom de um ano vão da 1ª à ${meetingsPerYear}ª.`, {
      code: EAppErrorCode.COPOM_MEETING_INVALID,
      metadata: { number, year },
    });
  }
}

export class CopomMeetingDateUnknownError extends DomainError {
  constructor({ number, year }: CopomMeeting) {
    super(`A data da ${number}ª reunião do Copom de ${year} não é conhecida.`, {
      code: EAppErrorCode.COPOM_MEETING_DATE_UNKNOWN,
      metadata: { number, year },
    });
  }
}
