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
  OfferRedemptionNotAllowedError,
  OfferRevisionConflictError,
} from './offer.error';
import {
  OfferCreated,
  OfferDeleted,
  OfferDetailsChanged,
  OfferMovedToCatalog,
  OfferTermsChanged,
} from './offer.events';
import { EOfferScope } from './offer-scope.enum';
import { OfferTerms } from './offer-terms.vo';
import type { RedemptionTerms } from './terms/redemption/redemption-terms.vo';
import type { RemunerationTerms } from './terms/remuneration/remuneration-terms.vo';
import { ETitleType } from './title-type.enum';
import { TITLE_TYPE_RULES } from './title-type-rules';

export interface OfferContent {
  // The user's own label; the terms already identify the offer.
  readonly name: string | null;
  readonly issuerName: string | null;
  readonly maturityDate: CalendarDate;
  readonly redemptionTerms: RedemptionTerms;
  readonly remunerationTerms: RemunerationTerms;
}

// Changed only by behavior methods; readonly fields never change.
interface OfferProps {
  readonly ownerId: string | null;
  name: string | null;
  issuerName: string | null;
  // Their title type never changes: it fixes the methodology and taxation.
  terms: OfferTerms;
  redemptionTerms: RedemptionTerms;
  // Where the offer can be used.
  scope: EOfferScope;
  // The offer a simulation's own terms came from; set only in the SIMULATION
  // scope, and null for terms typed from scratch.
  basedOnOfferId: string | null;
  deletedAt: UtcInstant | null;
}

export type CreateOfferProps = Pick<
  OfferContent,
  'maturityDate' | 'redemptionTerms' | 'remunerationTerms'
> &
  Partial<Pick<OfferContent, 'name' | 'issuerName'>> & {
    readonly titleType: ETitleType;
    readonly ownerId: string | null;
  };

export type CreateSimulationScopedOfferProps = CreateOfferProps & {
  // Simulation-scoped offers always belong to a user.
  readonly ownerId: string;
  readonly basedOnOfferId: string | null;
};

export type ReconstituteOfferProps = OfferProps & {
  readonly id: string;
  readonly revision: number;
  readonly termsRevision: number;
};

export type OfferEdit = Partial<OfferContent>;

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

  /** A catalog offer, listed in Ofertas. */
  static create(
    props: CreateOfferProps,
    occurredAt: UtcInstant,
  ): Result<Offer, DomainError> {
    return Offer.checkTerms(props).map((terms) =>
      Offer.createIn(
        { ...props, terms },
        EOfferScope.CATALOG,
        null,
        occurredAt,
      ),
    );
  }

  /** A simulation's own terms, used by that simulation only. */
  static createSimulationScoped(
    props: CreateSimulationScopedOfferProps,
    occurredAt: UtcInstant,
  ): Result<Offer, DomainError> {
    return Offer.checkTerms(props).map((terms) =>
      Offer.createIn(
        { ...props, terms },
        EOfferScope.SIMULATION,
        props.basedOnOfferId,
        occurredAt,
      ),
    );
  }

  private static createIn(
    props: Pick<
      CreateOfferProps,
      'ownerId' | 'name' | 'issuerName' | 'redemptionTerms'
    > & { readonly terms: OfferTerms },
    scope: EOfferScope,
    basedOnOfferId: string | null,
    occurredAt: UtcInstant,
  ): Offer {
    const { ownerId, terms, redemptionTerms } = props;
    const offer = new Offer(
      generateUuid(),
      {
        ownerId,
        ...Offer.normalize(terms.titleType, {
          name: props.name ?? null,
          issuerName: props.issuerName ?? null,
        }),
        terms,
        redemptionTerms,
        scope,
        basedOnOfferId,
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

  get terms(): OfferTerms {
    return this.props.terms;
  }

  get titleType(): ETitleType {
    return this.props.terms.titleType;
  }

  get ownerId(): string | null {
    return this.props.ownerId;
  }

  get name(): string | null {
    return this.props.name;
  }

  get issuerName(): string | null {
    return this.props.issuerName;
  }

  get maturityDate(): CalendarDate {
    return this.props.terms.maturityDate;
  }

  get redemptionTerms(): RedemptionTerms {
    return this.props.redemptionTerms;
  }

  get remunerationTerms(): RemunerationTerms {
    return this.props.terms.remuneration;
  }

  get scope(): EOfferScope {
    return this.props.scope;
  }

  get basedOnOfferId(): string | null {
    return this.props.basedOnOfferId;
  }

  get deletedAt(): UtcInstant | null {
    return this.props.deletedAt;
  }

  isVisibleTo(actorId: string | null): boolean {
    return this.props.ownerId === null || this.props.ownerId === actorId;
  }

  canBeChangedBy(actorId: string | null): boolean {
    return this.props.ownerId === actorId;
  }

  assertRevision(expected: number): Result<this, OfferRevisionConflictError> {
    return expected === this.revision
      ? Result.ok(this)
      : Result.err(new OfferRevisionConflictError(this.id, expected));
  }

  // A private copy for the actor, including of a system offer. A
  // simulation's own terms stay simulation-scoped with the same base, so a
  // duplicated simulation gets its own copy.
  duplicateFor(ownerId: string | null, occurredAt: UtcInstant): Offer {
    const scope = ownerId === null ? EOfferScope.CATALOG : this.props.scope;
    return Offer.createIn(
      {
        ownerId,
        name: this.props.name && `${this.props.name} (cópia)`,
        issuerName: this.props.issuerName,
        terms: this.props.terms,
        redemptionTerms: this.props.redemptionTerms,
      },
      scope,
      scope === EOfferScope.SIMULATION ? this.props.basedOnOfferId : null,
      occurredAt,
    );
  }

  /** Lists a simulation's own terms in Ofertas; the simulation keeps using them. */
  moveToCatalog(occurredAt: UtcInstant): this {
    if (this.props.scope === EOfferScope.CATALOG) return this;
    this.props.scope = EOfferScope.CATALOG;
    this.props.basedOnOfferId = null;
    this.revisionTracker.increment();
    return this.apply(new OfferMovedToCatalog(this.id, occurredAt));
  }

  edit(edit: OfferEdit, occurredAt: UtcInstant): Result<this, DomainError> {
    const content: OfferContent = {
      ...Offer.normalize(this.titleType, {
        name: edit.name === undefined ? this.name : edit.name,
        issuerName:
          edit.issuerName === undefined ? this.issuerName : edit.issuerName,
      }),
      maturityDate: edit.maturityDate ?? this.maturityDate,
      redemptionTerms: edit.redemptionTerms ?? this.redemptionTerms,
      remunerationTerms: edit.remunerationTerms ?? this.remunerationTerms,
    };
    const checked = Offer.checkTerms({ titleType: this.titleType, ...content });
    if (checked.isErr()) return checked;
    const terms = checked.value;
    const termsChanged = !terms.equals(this.props.terms);
    const detailsChanged = !this.hasDetails(content);
    if (!termsChanged && !detailsChanged) return Result.ok(this);

    this.props.name = content.name;
    this.props.issuerName = content.issuerName;
    this.props.terms = terms;
    this.props.redemptionTerms = content.redemptionTerms;
    this.revisionTracker.increment();
    if (termsChanged) {
      this.termsRevisionTracker.increment();
      this.apply(new OfferTermsChanged(this.id, occurredAt));
    }
    if (detailsChanged)
      this.apply(new OfferDetailsChanged(this.id, occurredAt));
    return Result.ok(this);
  }

  delete(at: UtcInstant): this {
    if (this.props.deletedAt) return this;
    this.props.deletedAt = at;
    this.revisionTracker.increment();
    return this.apply(new OfferDeleted(this.id, at));
  }

  override markPersisted(): this {
    this.termsRevisionTracker.markPersisted();
    return super.markPersisted();
  }

  private hasDetails(content: OfferContent): boolean {
    return (
      content.name === this.props.name &&
      content.issuerName === this.props.issuerName &&
      content.redemptionTerms.equals(this.props.redemptionTerms)
    );
  }

  // Judges the terms together, so an edit can change the remuneration and the
  // maturity that goes with it.
  private static checkTerms({
    titleType,
    maturityDate,
    remunerationTerms,
    redemptionTerms,
  }: Pick<
    CreateOfferProps,
    'titleType' | 'maturityDate' | 'remunerationTerms' | 'redemptionTerms'
  >): Result<OfferTerms, DomainError> {
    const terms = OfferTerms.create({
      titleType,
      maturityDate,
      remuneration: remunerationTerms,
    });
    if (terms.isErr()) return terms;
    return TITLE_TYPE_RULES[titleType].redemptionKinds.includes(
      redemptionTerms.kind,
    )
      ? terms
      : Result.err(new OfferRedemptionNotAllowedError(titleType));
  }

  private static normalize(
    titleType: ETitleType,
    { name, issuerName }: Pick<OfferContent, 'name' | 'issuerName'>,
  ): Pick<OfferContent, 'name' | 'issuerName'> {
    return {
      name: name?.trim() || null,
      issuerName:
        TITLE_TYPE_RULES[titleType].fixedIssuerName ??
        (issuerName?.trim() || null),
    };
  }
}
