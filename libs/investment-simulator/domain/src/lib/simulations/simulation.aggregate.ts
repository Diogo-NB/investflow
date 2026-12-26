import {
  AggregateRoot,
  generateUuid,
  Result,
  Revision,
  UtcInstant,
} from '@investflow/shared-domain';
import type { TitleTerms } from '../offers/title-terms.vo';
import { InvestmentInputs } from './investment-inputs.vo';
import {
  SimulationCalculation,
  SimulationCalculationCause,
  SimulationCalculationOutcome,
} from './simulation-calculation.vo';
import { SimulationResult } from './simulation-result.vo';
import {
  SimulationCalculationStaleError,
  SimulationDeletedError,
  SimulationRevisionConflictError,
} from './simulation.error';
import {
  SimulationCalculationRequested,
  SimulationCreated,
  SimulationEdited,
} from './simulation.events';

// Changed only by behavior methods; readonly fields never change.
interface SimulationProps {
  readonly ownerId: string;
  termsSource: SimulationTermsSource;
  investment: InvestmentInputs;
  calculation: SimulationCalculation;
  // The last successful calculation; null until the first one.
  result: SimulationResult | null;
  deletedAt: UtcInstant | null;
}

export type SimulationTermsSource =
  | {
      readonly offerId: string;
      readonly ownTerms: null;
      readonly basedOnOfferId: null;
    }
  | {
      readonly offerId: null;
      readonly ownTerms: TitleTerms;
      readonly basedOnOfferId: string | null;
    };

export interface SimulationPremisesProps {
  readonly termsSource: SimulationTermsSource;
  readonly investment: InvestmentInputs;
}

interface EditSimulationProps extends SimulationPremisesProps {
  readonly cause: SimulationCalculationCause;
  readonly occurredAt: UtcInstant;
}

interface CreateSimulationProps extends EditSimulationProps {
  readonly ownerId: string;
}

export type ReconstituteSimulationProps = SimulationProps & {
  readonly id: string;
  readonly revision: number;
};

export class Simulation extends AggregateRoot {
  private constructor(
    id: string,
    private readonly props: SimulationProps,
    revision: Revision,
  ) {
    super(id, revision);
  }

  static create({
    ownerId,
    termsSource,
    investment,
    cause,
    occurredAt,
  }: CreateSimulationProps): Simulation {
    const simulation = new Simulation(
      generateUuid(),
      {
        ownerId,
        termsSource: { ...termsSource },
        investment,
        calculation: SimulationCalculation.pending(cause, 1, occurredAt),
        result: null,
        deletedAt: null,
      },
      Revision.initial(),
    );
    return simulation.apply(new SimulationCreated(simulation.id, occurredAt));
  }

  static reconstitute(props: ReconstituteSimulationProps): Simulation {
    const { id, revision, ...state } = props;
    return new Simulation(id, state, Revision.restore(revision));
  }

  get ownerId(): string {
    return this.props.ownerId;
  }

  get termsSource(): SimulationTermsSource {
    return this.props.termsSource;
  }

  get offerId(): string | null {
    return this.termsSource.offerId;
  }

  get ownTerms(): TitleTerms | null {
    return this.termsSource.ownTerms;
  }

  get basedOnOfferId(): string | null {
    return this.termsSource.basedOnOfferId;
  }

  isBasedOn(offerId: string): boolean {
    return this.basedOnOfferId === offerId || this.offerId === offerId;
  }

  get investment(): InvestmentInputs {
    return this.props.investment;
  }

  get calculation(): SimulationCalculation {
    return this.props.calculation;
  }

  get result(): SimulationResult | null {
    return this.props.result;
  }

  get deletedAt(): UtcInstant | null {
    return this.props.deletedAt;
  }

  assertRevision(
    expected: number,
  ): Result<this, SimulationRevisionConflictError> {
    return expected === this.revision
      ? Result.ok(this)
      : Result.err(new SimulationRevisionConflictError(this.id, expected));
  }

  // Queues a calculation even when nothing changed, so saving again picks up
  // edits to the offer and forecast.
  edit({
    termsSource,
    investment,
    cause,
    occurredAt,
  }: EditSimulationProps): Result<this, SimulationDeletedError> {
    if (this.props.deletedAt) {
      return Result.err(new SimulationDeletedError(this.id));
    }
    const isUnchanged =
      termsSource.offerId === this.offerId &&
      termsSource.basedOnOfferId === this.basedOnOfferId &&
      (this.ownTerms
        ? termsSource.ownTerms?.equals(this.ownTerms)
        : termsSource.ownTerms === null) &&
      investment.equals(this.investment);
    this.props.termsSource = { ...termsSource };
    this.props.investment = investment;
    if (!isUnchanged) this.revisionTracker.increment();
    this.queueCalculation(cause, occurredAt);
    return Result.ok(this.apply(new SimulationEdited(this.id, occurredAt)));
  }

  requestCalculation(
    cause: SimulationCalculationCause,
    at: UtcInstant,
  ): Result<this, SimulationDeletedError> {
    if (this.props.deletedAt) {
      return Result.err(new SimulationDeletedError(this.id));
    }
    this.queueCalculation(cause, at);
    return Result.ok(
      this.apply(new SimulationCalculationRequested(this.id, at)),
    );
  }

  // An INVALID outcome keeps the last successful result.
  recordCalculation(
    outcome: SimulationCalculationOutcome,
    at: UtcInstant,
  ): Result<this, SimulationCalculationStaleError> {
    const { simulationRevision } = outcome;
    if (this.props.deletedAt || simulationRevision !== this.revision) {
      return Result.err(
        new SimulationCalculationStaleError(this.id, simulationRevision),
      );
    }
    this.props.calculation = this.props.calculation.recorded(outcome, at);
    if (outcome.kind === 'CALCULATED') this.props.result = outcome.result;
    return Result.ok(this);
  }

  // Callers check first that no outcome for the current premises was
  // recorded, which needs the offer and forecast.
  markCalculationFailed(at: UtcInstant): this {
    this.props.calculation = this.props.calculation.failed(at);
    return this;
  }

  delete(at: UtcInstant): this {
    if (this.props.deletedAt) return this;
    this.props.deletedAt = at;
    this.revisionTracker.increment();
    return this;
  }

  // Each caller raises the event saying why, which the calculation consumer
  // also handles.
  private queueCalculation(
    cause: SimulationCalculationCause,
    at: UtcInstant,
  ): void {
    this.props.calculation = SimulationCalculation.pending(
      cause,
      this.revision,
      at,
    );
  }
}
