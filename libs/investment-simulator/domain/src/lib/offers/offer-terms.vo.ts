import { CalendarDate, Result, ValueObject } from '@investflow/shared-domain';
import {
  OfferMaturityDayNotAllowedError,
  OfferRemunerationNotAllowedError,
} from './offer.error';
import type { RemunerationTerms } from './terms/remuneration/remuneration-terms.vo';
import { TITLE_TYPE_RULES } from './title-type-rules';
import type { ETitleType } from './title-type.enum';

export interface OfferTermsProps {
  readonly titleType: ETitleType;
  readonly maturityDate: CalendarDate;
  readonly remuneration: RemunerationTerms;
}

// What a calculation reads of an offer belongs here, and changing it
// recalculates the offer's simulations. Redemption joins when early redemption
// is calculated.
export class OfferTerms extends ValueObject<OfferTerms> {
  private constructor(private readonly props: OfferTermsProps) {
    super();
  }

  /** Fails when the title is not sold on these terms. */
  static create(
    props: OfferTermsProps,
  ): Result<
    OfferTerms,
    OfferRemunerationNotAllowedError | OfferMaturityDayNotAllowedError
  > {
    const { titleType, maturityDate, remuneration } = props;
    const rule =
      TITLE_TYPE_RULES[titleType].remunerations.ruleFor(remuneration);
    if (!rule) {
      return Result.err(new OfferRemunerationNotAllowedError(titleType));
    }
    const { maturityDay } = rule;
    if (maturityDay !== null && maturityDate.day !== maturityDay) {
      return Result.err(
        new OfferMaturityDayNotAllowedError(titleType, maturityDay),
      );
    }
    return Result.ok(new OfferTerms({ titleType, maturityDate, remuneration }));
  }

  /** Only for stored terms: they met the rules in force when they were saved. */
  static reconstitute(props: OfferTermsProps): OfferTerms {
    return new OfferTerms({ ...props });
  }

  get titleType(): ETitleType {
    return this.props.titleType;
  }

  get maturityDate(): CalendarDate {
    return this.props.maturityDate;
  }

  get remuneration(): RemunerationTerms {
    return this.props.remuneration;
  }

  equals(other: OfferTerms): boolean {
    return (
      this.titleType === other.titleType &&
      this.maturityDate.equals(other.maturityDate) &&
      this.remuneration.equals(other.remuneration)
    );
  }
}
