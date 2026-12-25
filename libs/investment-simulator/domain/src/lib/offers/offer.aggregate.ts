import {
  CalendarDate,
  AggregateRoot,
  DomainError,
  generateUuid,
  Result,
  Revision,
  UtcInstant,
} from '@investflow/shared-domain';
import {
  OfferReadOnlyError,
  OfferTitleTypeChangeError,
  OfferRevisionConflictError,
} from './offer.error';
import {
  OfferCreated,
  OfferDeleted,
  OfferDetailsChanged,
  OfferTermsChanged,
} from './offer.events';
import type { RedemptionTerms } from './terms/redemption/redemption-terms.vo';
import type { RemunerationTerms } from './terms/remuneration/remuneration-terms.vo';
import { ETitleType } from './title-type.enum';
import { TitleTerms, type TitleTermsProps } from './title-terms.vo';

interface OfferProps {
  readonly ownerId: string | null;
  name: string | null;
  terms: TitleTerms;
  deletedAt: UtcInstant | null;
}

export interface CreateOfferProps {
  readonly ownerId: string | null;
  readonly name?: string | null;
  readonly terms: TitleTerms;
  readonly occurredAt: UtcInstant;
}

export type ReconstituteOfferProps = OfferProps & {
  readonly id: string;
  readonly revision: number;
  readonly termsRevision: number;
};

interface OfferEdit {
  readonly expectedRevision?: number;
  readonly actorId: string | null;
  readonly name?: string | null;
  readonly terms?: Partial<TitleTermsProps>;
  readonly occurredAt: UtcInstant;
}

export class Offer extends AggregateRoot {
  private constructor(
    id: string,
    private readonly props: OfferProps,
    revision: Revision,
    // Raised only by changes to what a calculation reads, so results stay
    // current across renames.
    private readonly termsRevisionTracker: Revision,
  ) {
    super(id, revision);
  }

  static create({ ownerId, name, terms, occurredAt }: CreateOfferProps): Offer {
    const offer = new Offer(
      generateUuid(),
      {
        ownerId,
        name: name?.trim() || null,
        terms,
        deletedAt: null,
      },
      Revision.initial(),
      Revision.initial(),
    );
    return offer.apply(new OfferCreated(offer.id, occurredAt));
  }

  static reconstitute(props: ReconstituteOfferProps): Offer {
    const { id, revision, termsRevision, ...state } = props;
    return new Offer(
      id,
      state,
      Revision.restore(revision),
      Revision.restore(termsRevision),
    );
  }

  get termsRevision(): number {
    return this.termsRevisionTracker.value;
  }

  get titleType(): ETitleType {
    return this.terms.titleType;
  }

  get terms(): TitleTerms {
    return this.props.terms;
  }

  get ownerId(): string | null {
    return this.props.ownerId;
  }

  get name(): string | null {
    return this.props.name;
  }

  get issuerName(): string | null {
    return this.terms.issuerName;
  }

  get maturityDate(): CalendarDate {
    return this.terms.maturityDate;
  }

  get redemptionTerms(): RedemptionTerms {
    return this.terms.redemptionTerms;
  }

  get remunerationTerms(): RemunerationTerms {
    return this.terms.remunerationTerms;
  }

  get deletedAt(): UtcInstant | null {
    return this.props.deletedAt;
  }

  isVisibleTo(actorId: string | null): boolean {
    return this.props.ownerId === null || this.props.ownerId === actorId;
  }

  private canBeChangedBy(actorId: string | null): boolean {
    return this.props.ownerId === actorId;
  }

  assertRevision(expected: number): Result<this, OfferRevisionConflictError> {
    return expected === this.revision
      ? Result.ok(this)
      : Result.err(new OfferRevisionConflictError(this.id, expected));
  }

  duplicateFor({
    ownerId,
    occurredAt,
  }: Pick<CreateOfferProps, 'ownerId' | 'occurredAt'>): Offer {
    return Offer.create({
      ownerId,
      name: this.name && `${this.name} (cópia)`,
      terms: this.terms,
      occurredAt,
    });
  }

  edit(edit: OfferEdit): Result<this, DomainError> {
    if (!this.canBeChangedBy(edit.actorId))
      return Result.err(new OfferReadOnlyError(this.id));
    if (edit.expectedRevision !== undefined) {
      const current = this.assertRevision(edit.expectedRevision);
      if (current.isErr()) return current;
    }
    if (
      edit.terms?.titleType !== undefined &&
      edit.terms.titleType !== this.titleType
    ) {
      return Result.err(new OfferTitleTypeChangeError());
    }
    const next = edit.terms
      ? this.terms.with(edit.terms)
      : Result.ok(this.terms);
    if (next.isErr()) return next;
    const terms = next.value;
    const name =
      edit.name === undefined ? this.name : edit.name?.trim() || null;
    if (name === this.name && terms.equals(this.terms)) return Result.ok(this);

    const termsChanged = !terms.isCalculatedLike(this.terms);
    const detailsChanged =
      name !== this.name ||
      terms.issuerName !== this.terms.issuerName ||
      !terms.redemptionTerms.equals(this.terms.redemptionTerms);

    this.props.name = name;
    this.props.terms = terms;
    this.revisionTracker.increment();
    if (termsChanged) {
      this.termsRevisionTracker.increment();
      this.apply(new OfferTermsChanged(this.id, edit.occurredAt));
    }
    if (detailsChanged)
      this.apply(new OfferDetailsChanged(this.id, edit.occurredAt));
    return Result.ok(this);
  }

  delete({
    actorId,
    occurredAt,
  }: Pick<OfferEdit, 'actorId' | 'occurredAt'>): Result<
    this,
    OfferReadOnlyError
  > {
    if (!this.canBeChangedBy(actorId))
      return Result.err(new OfferReadOnlyError(this.id));
    if (this.deletedAt) return Result.ok(this);
    this.props.deletedAt = occurredAt;
    this.revisionTracker.increment();
    return Result.ok(this.apply(new OfferDeleted(this.id, occurredAt)));
  }

  override markPersisted(): this {
    this.termsRevisionTracker.markPersisted();
    return super.markPersisted();
  }
}
