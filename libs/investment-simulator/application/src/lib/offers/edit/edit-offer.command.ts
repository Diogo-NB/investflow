import {
  RedemptionTerms,
  type TitleTermsProps,
} from '@investflow/investment-simulator-domain';
import { CalendarDate } from '@investflow/shared-domain';
import {
  EditOfferCommandInput,
  OfferIdCommandInput,
} from '../shared/offer-command-input.type';
import { RemunerationCodec } from '../shared/remuneration-codec';

export class EditOfferCommand {
  private constructor(
    private readonly props: {
      readonly actorId: string | null;
      readonly offerId: string;
      readonly revision: number;
      readonly name: string | null | undefined;
      readonly terms: Partial<TitleTermsProps>;
    },
  ) {}

  get actorId() {
    return this.props.actorId;
  }

  get offerId() {
    return this.props.offerId;
  }

  get revision() {
    return this.props.revision;
  }

  get name() {
    return this.props.name;
  }

  get terms() {
    return this.props.terms;
  }

  static fromRequest(
    actorId: string | null,
    params: OfferIdCommandInput,
    request: EditOfferCommandInput,
  ): EditOfferCommand {
    return new EditOfferCommand({
      actorId,
      offerId: params.offerId,
      revision: request.revision,
      name: request.name,
      terms: {
        titleType: request.titleType,
        issuerName: request.issuerName,
        maturityDate:
          request.maturityDate === undefined
            ? undefined
            : CalendarDate.of(request.maturityDate),
        redemptionTerms:
          request.redemptionTerms &&
          RedemptionTerms.create(request.redemptionTerms.kind),
        remunerationTerms:
          request.remunerationTerms &&
          RemunerationCodec.decode(request.remunerationTerms),
      },
    });
  }
}
