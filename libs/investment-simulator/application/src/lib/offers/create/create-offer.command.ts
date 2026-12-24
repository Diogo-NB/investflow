import {
  RedemptionTerms,
  RemunerationTerms,
  ETitleType,
} from '@investflow/investment-simulator-domain';
import { CalendarDate } from '@investflow/shared-domain';
import { CreateOfferCommandInput } from '../shared/offer-command-input.type';
import { RemunerationCodec } from '../shared/remuneration-codec';

export class CreateOfferCommand {
  private constructor(
    // Null is the system, used by seed and import processes.
    readonly actorId: string | null,
    readonly titleType: ETitleType,
    readonly name: string | null,
    readonly issuerName: string | null,
    readonly maturityDate: CalendarDate,
    readonly redemptionTerms: RedemptionTerms,
    readonly remunerationTerms: RemunerationTerms,
  ) {}

  static fromRequest(
    actorId: string | null,
    request: CreateOfferCommandInput,
  ): CreateOfferCommand {
    return new CreateOfferCommand(
      actorId,
      request.titleType,
      request.name ?? null,
      request.issuerName ?? null,
      CalendarDate.of(request.maturityDate),
      RedemptionTerms.create(request.redemptionTerms.kind),
      RemunerationCodec.decode(request.remunerationTerms),
    );
  }
}
