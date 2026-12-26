import { CalendarDate, Result, ValueObject } from '@investflow/shared-domain';
import type { RedemptionTerms } from './terms/redemption/redemption-terms.vo';
import type { RemunerationTerms } from './terms/remuneration/remuneration-terms.vo';
import {
  TitleMaturityDayNotAllowedError,
  TitleRedemptionNotAllowedError,
  TitleRemunerationNotAllowedError,
  type TitleTermsNotAllowedError,
} from './title-terms.error';
import type { ETitleType } from './title-type.enum';
import { TITLE_TYPE_RULES } from './title-type-rules';

export interface TitleTermsProps {
  readonly titleType: ETitleType;
  readonly issuerName: string | null;
  readonly maturityDate: CalendarDate;
  readonly redemptionTerms: RedemptionTerms;
  readonly remunerationTerms: RemunerationTerms;
}

export class TitleTerms extends ValueObject<TitleTerms> {
  private constructor(private readonly props: TitleTermsProps) {
    super();
  }

  static create(
    props: TitleTermsProps,
  ): Result<TitleTerms, TitleTermsNotAllowedError> {
    const { titleType, maturityDate, redemptionTerms, remunerationTerms } =
      props;
    const { remunerations, redemptionKinds, fixedIssuerName } =
      TITLE_TYPE_RULES[titleType];
    const rule = remunerations.ruleFor(remunerationTerms);
    if (!rule)
      return Result.err(new TitleRemunerationNotAllowedError(titleType));
    if (rule.maturityDay !== null && maturityDate.day !== rule.maturityDay) {
      return Result.err(
        new TitleMaturityDayNotAllowedError(titleType, rule.maturityDay),
      );
    }
    if (!redemptionKinds.includes(redemptionTerms.kind)) {
      return Result.err(new TitleRedemptionNotAllowedError(titleType));
    }
    return Result.ok(
      new TitleTerms({
        ...props,
        issuerName: fixedIssuerName ?? (props.issuerName?.trim() || null),
      }),
    );
  }

  static reconstitute(props: TitleTermsProps): TitleTerms {
    return new TitleTerms({ ...props });
  }

  get titleType(): ETitleType {
    return this.props.titleType;
  }

  get issuerName(): string | null {
    return this.props.issuerName;
  }

  get maturityDate(): CalendarDate {
    return this.props.maturityDate;
  }

  get redemptionTerms(): RedemptionTerms {
    return this.props.redemptionTerms;
  }

  get remunerationTerms(): RemunerationTerms {
    return this.props.remunerationTerms;
  }

  with(
    change: Partial<TitleTermsProps>,
  ): Result<TitleTerms, TitleTermsNotAllowedError> {
    return TitleTerms.create({
      titleType: change.titleType ?? this.titleType,
      issuerName:
        change.issuerName === undefined ? this.issuerName : change.issuerName,
      maturityDate: change.maturityDate ?? this.maturityDate,
      redemptionTerms: change.redemptionTerms ?? this.redemptionTerms,
      remunerationTerms: change.remunerationTerms ?? this.remunerationTerms,
    });
  }

  isCalculatedLike(other: TitleTerms): boolean {
    return (
      this.titleType === other.titleType &&
      this.maturityDate.equals(other.maturityDate) &&
      this.remunerationTerms.equals(other.remunerationTerms)
    );
  }

  equals(other: TitleTerms): boolean {
    return (
      this.isCalculatedLike(other) &&
      this.issuerName === other.issuerName &&
      this.redemptionTerms.equals(other.redemptionTerms)
    );
  }
}
