import { DomainError, EAppErrorCode } from '@investflow/shared-domain';
import { CopomMeeting } from './copom-meeting.vo';

export class CopomMeetingDateUnknownError extends DomainError {
  constructor({ number, year }: CopomMeeting) {
    super(`A data da ${number}ª reunião do Copom de ${year} não é conhecida.`, {
      code: EAppErrorCode.COPOM_MEETING_DATE_UNKNOWN,
      metadata: { number, year },
    });
  }
}
