import {
  AggregateRoot,
  generateUuid,
  Result,
  Revision,
  UtcInstant,
} from '@investflow/shared-domain';
import type { EEconomicIndex } from '../curves/economic-index.enum';
import { INDEX_VALUE_CONVENTIONS } from '../curves/index-value-convention.domain-service';
import type { ForecastStep } from './forecast-step.vo';
import {
  InvalidUserIndexForecastError,
  UserIndexForecastRevisionConflictError,
} from './user-index-forecast.error';
import { UserIndexForecastStepsChanged } from './user-index-forecast.events';

// Changed only by behavior methods; readonly fields never change.
interface UserIndexForecastProps {
  readonly ownerId: string;
  // Fixes the value convention.
  readonly index: EEconomicIndex;
  name: string;
  // Sorted by date, never two on the same one. Published values win over them
  // when a calculation reads both, so a date that passed stays valid.
  steps: readonly ForecastStep[];
  deletedAt: UtcInstant | null;
}

export type CreateUserIndexForecastProps = Pick<
  UserIndexForecastProps,
  'ownerId' | 'index' | 'name' | 'steps'
>;

export type ReconstituteUserIndexForecastProps = UserIndexForecastProps & {
  readonly id: string;
  readonly revision: number;
  readonly valuesRevision: number;
};

export interface UserIndexForecastEdit {
  readonly name?: string;
  readonly steps?: readonly ForecastStep[];
}

// What a user expects of an index. It says nothing about the past, which the
// published values tell.
export class UserIndexForecast extends AggregateRoot {
  // Ten years of months.
  static readonly STEP_LIMIT = 120;

  private constructor(
    id: string,
    private readonly props: UserIndexForecastProps,
    revision: Revision,
    // Raised only by changes to the steps, so results stay current across
    // renames.
    private readonly valuesRevisionTracker: Revision,
  ) {
    super(id, revision);
  }

  static create(
    props: CreateUserIndexForecastProps,
  ): Result<UserIndexForecast, InvalidUserIndexForecastError> {
    const name = props.name.trim();
    const steps = sortSteps(props.steps);
    const invalid =
      UserIndexForecast.validateName(name) ??
      UserIndexForecast.validateSteps(props.index, steps);
    if (invalid) return Result.err(invalid);

    return Result.ok(
      new UserIndexForecast(
        generateUuid(),
        {
          ownerId: props.ownerId,
          index: props.index,
          name,
          steps,
          deletedAt: null,
        },
        Revision.initial(),
        Revision.initial(),
      ),
    );
  }

  static reconstitute(
    props: ReconstituteUserIndexForecastProps,
  ): UserIndexForecast {
    const { id, revision, valuesRevision, ...state } = props;
    return new UserIndexForecast(
      id,
      { ...state, steps: sortSteps(state.steps) },
      Revision.restore(revision),
      Revision.restore(valuesRevision),
    );
  }

  get valuesRevision(): number {
    return this.valuesRevisionTracker.value;
  }

  get ownerId(): string {
    return this.props.ownerId;
  }

  get index(): EEconomicIndex {
    return this.props.index;
  }

  get name(): string {
    return this.props.name;
  }

  get steps(): readonly ForecastStep[] {
    return [...this.props.steps];
  }

  get deletedAt(): UtcInstant | null {
    return this.props.deletedAt;
  }

  assertRevision(
    expected: number,
  ): Result<this, UserIndexForecastRevisionConflictError> {
    return expected === this.revision
      ? Result.ok(this)
      : Result.err(
          new UserIndexForecastRevisionConflictError(this.id, expected),
        );
  }

  edit(
    edit: UserIndexForecastEdit,
    occurredAt: UtcInstant,
  ): Result<this, InvalidUserIndexForecastError> {
    const name = edit.name?.trim() ?? this.props.name;
    const steps = edit.steps ? sortSteps(edit.steps) : this.props.steps;
    const areStepsUnchanged = this.hasSteps(steps);
    const invalid =
      UserIndexForecast.validateName(name) ??
      (areStepsUnchanged
        ? null
        : UserIndexForecast.validateSteps(this.props.index, steps));
    if (invalid) return Result.err(invalid);
    if (areStepsUnchanged && name === this.props.name) return Result.ok(this);

    this.props.name = name;
    this.revisionTracker.increment();
    if (!areStepsUnchanged) {
      this.props.steps = steps;
      this.valuesRevisionTracker.increment();
      this.apply(new UserIndexForecastStepsChanged(this.id, occurredAt));
    }
    return Result.ok(this);
  }

  delete(at: UtcInstant): this {
    if (this.props.deletedAt) return this;
    this.props.deletedAt = at;
    this.revisionTracker.increment();
    return this;
  }

  override markPersisted(): this {
    this.valuesRevisionTracker.markPersisted();
    return super.markPersisted();
  }

  private hasSteps(other: readonly ForecastStep[]): boolean {
    const { steps } = this.props;
    return (
      other.length === steps.length &&
      other.every((step, i) => step.equals(steps[i]))
    );
  }

  private static validateName(
    name: string,
  ): InvalidUserIndexForecastError | null {
    return name.length
      ? null
      : new InvalidUserIndexForecastError('Informe o nome da previsão.');
  }

  private static validateSteps(
    index: EEconomicIndex,
    steps: readonly ForecastStep[],
  ): InvalidUserIndexForecastError | null {
    if (steps.length === 0) {
      return new InvalidUserIndexForecastError(
        'Informe ao menos uma mudança prevista.',
      );
    }
    const limit = UserIndexForecast.STEP_LIMIT;
    if (steps.length > limit) {
      return new InvalidUserIndexForecastError(
        `Uma previsão tem no máximo ${limit} mudanças.`,
        { limit },
      );
    }

    const convention = INDEX_VALUE_CONVENTIONS[index];
    for (const [i, step] of steps.entries()) {
      const invalid = convention.validateStep(step);
      if (invalid) return invalid;
      if (i > 0 && steps[i - 1].startDate.equals(step.startDate)) {
        return new InvalidUserIndexForecastError(
          'Há mais de uma mudança na mesma data.',
          { startDate: step.startDate.toIsoString() },
        );
      }
    }
    return null;
  }
}

function sortSteps(steps: readonly ForecastStep[]): readonly ForecastStep[] {
  return [...steps].sort((a, b) => b.startDate.daysUntil(a.startDate));
}
