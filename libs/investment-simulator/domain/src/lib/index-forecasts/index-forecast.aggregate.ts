import {
  AggregateRoot,
  CalendarDate,
  generateUuid,
  Result,
  Revision,
  UtcInstant,
} from '@investflow/shared-domain';
import type { EEconomicIndex } from '../curves/economic-index.enum';
import {
  INDEX_VALUE_CONVENTIONS,
  type SurveyedIndexMedian,
} from '../curves/index-value-convention.domain-service';
import type { ForecastStep } from './forecast-step.vo';
import {
  IndexForecastInUseError,
  IndexForecastReadOnlyError,
  IndexForecastRevisionConflictError,
  InvalidIndexForecastError,
} from './index-forecast.error';
import {
  IndexForecastValuesChanged,
  IndexForecastSurveyApplied,
} from './index-forecast.events';

// The market survey a forecast's steps came from.
export interface AppliedSurvey {
  readonly date: CalendarDate;
  // The last date surveyed. The last step's value goes on after it only because
  // nothing says otherwise.
  readonly endDate: CalendarDate;
}

// Changed only by behavior methods; readonly fields never change.
interface IndexForecastProps {
  // Null for the market's, one for each index.
  readonly ownerId: string | null;
  // Fixes the value convention.
  readonly index: EEconomicIndex;
  name: string;
  // Sorted by date, never two on the same one, and kept as surveyed or typed:
  // published values win over them when a calculation reads both. Only the
  // market's may have none, before its first survey.
  steps: readonly ForecastStep[];
  // Null on a user's, and on the market's before the first one.
  survey: AppliedSurvey | null;
  deletedAt: UtcInstant | null;
}

export type CreateIndexForecastProps = Pick<
  IndexForecastProps,
  'index' | 'name' | 'steps'
> & { readonly ownerId: string };

export type ReconstituteIndexForecastProps = IndexForecastProps & {
  readonly id: string;
  readonly revision: number;
};

export interface IndexForecastEdit {
  readonly name?: string;
  readonly steps?: readonly ForecastStep[];
}

// What the market or a user expects of an index. It says nothing about the past,
// which the published values tell. The database starts with the market's of each
// index, so no operation creates one.
export class IndexForecast extends AggregateRoot {
  // Ten years of months.
  static readonly STEP_LIMIT = 120;

  private constructor(
    id: string,
    private readonly props: IndexForecastProps,
    revision: Revision,
  ) {
    super(id, revision);
  }

  static create(
    props: CreateIndexForecastProps,
  ): Result<IndexForecast, InvalidIndexForecastError> {
    const name = props.name.trim();
    const steps = sortSteps(props.steps);
    const invalid =
      IndexForecast.validateName(name) ??
      IndexForecast.validateSteps(props.index, steps);
    if (invalid) return Result.err(invalid);

    return Result.ok(
      new IndexForecast(
        generateUuid(),
        {
          ownerId: props.ownerId,
          index: props.index,
          name,
          steps,
          survey: null,
          deletedAt: null,
        },
        Revision.initial(),
      ),
    );
  }

  static reconstitute(props: ReconstituteIndexForecastProps): IndexForecast {
    const { id, revision, ...state } = props;
    return new IndexForecast(
      id,
      { ...state, steps: sortSteps(state.steps) },
      Revision.restore(revision),
    );
  }

  get ownerId(): string | null {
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

  get survey(): AppliedSurvey | null {
    return this.props.survey;
  }

  get deletedAt(): UtcInstant | null {
    return this.props.deletedAt;
  }

  isVisibleTo(actorId: string): boolean {
    return this.props.ownerId === null || this.props.ownerId === actorId;
  }

  assertRevision(
    expected: number,
  ): Result<this, IndexForecastRevisionConflictError> {
    return expected === this.revision
      ? Result.ok(this)
      : Result.err(new IndexForecastRevisionConflictError(this.id, expected));
  }

  edit(
    actorId: string,
    edit: IndexForecastEdit,
    occurredAt: UtcInstant,
  ): Result<this, IndexForecastReadOnlyError | InvalidIndexForecastError> {
    if (!this.canBeChangedBy(actorId)) {
      return Result.err(new IndexForecastReadOnlyError(this.id));
    }
    const name = edit.name?.trim() ?? this.props.name;
    const steps = edit.steps ? sortSteps(edit.steps) : this.props.steps;
    const areStepsUnchanged = this.hasSteps(steps);
    const invalid =
      IndexForecast.validateName(name) ??
      (areStepsUnchanged
        ? null
        : IndexForecast.validateSteps(this.props.index, steps));
    if (invalid) return Result.err(invalid);
    if (areStepsUnchanged && name === this.props.name) return Result.ok(this);

    this.props.name = name;
    this.revisionTracker.increment();
    if (!areStepsUnchanged) {
      this.props.steps = steps;
      this.apply(new IndexForecastValuesChanged(this.id, occurredAt));
    }
    return Result.ok(this);
  }

  // A survey no newer than the last one is ignored, so a redelivered or late
  // one changes nothing.
  applySurvey(
    surveyDate: CalendarDate,
    medians: readonly SurveyedIndexMedian[],
    occurredAt: UtcInstant,
  ): Result<this, InvalidIndexForecastError> {
    const { ownerId, index, survey } = this.props;
    if (ownerId !== null) {
      return Result.err(
        new InvalidIndexForecastError(
          'Só a previsão do mercado segue as pesquisas do Banco Central.',
        ),
      );
    }
    if (survey?.date.isOnOrAfter(surveyDate)) return Result.ok(this);

    const surveyed = INDEX_VALUE_CONVENTIONS[index].forecastFrom(medians);
    if (!surveyed) {
      return Result.err(
        new InvalidIndexForecastError(
          'A pesquisa não tem previsões para este índice.',
          { surveyDate: surveyDate.toIsoString() },
        ),
      );
    }
    const areStepsUnchanged = this.hasSteps(surveyed.steps);
    this.props.steps = surveyed.steps;
    this.props.survey = { date: surveyDate, endDate: surveyed.endDate };
    this.revisionTracker.increment();
    if (!areStepsUnchanged) {
      this.apply(new IndexForecastValuesChanged(this.id, occurredAt));
    }
    return Result.ok(
      this.apply(
        new IndexForecastSurveyApplied(
          this.id,
          index,
          surveyDate,
          medians,
          occurredAt,
        ),
      ),
    );
  }

  // Who may change it is checked first, or the refusal would tell a user how many
  // simulations everyone has on the market's.
  delete(
    actorId: string,
    simulationCount: number,
    at: UtcInstant,
  ): Result<this, IndexForecastReadOnlyError | IndexForecastInUseError> {
    if (!this.canBeChangedBy(actorId)) {
      return Result.err(new IndexForecastReadOnlyError(this.id));
    }
    if (this.props.deletedAt) return Result.ok(this);
    if (simulationCount > 0) {
      return Result.err(new IndexForecastInUseError(simulationCount));
    }

    this.props.deletedAt = at;
    this.revisionTracker.increment();
    return Result.ok(this);
  }

  private canBeChangedBy(actorId: string): boolean {
    return this.props.ownerId === actorId;
  }

  private hasSteps(other: readonly ForecastStep[]): boolean {
    const { steps } = this.props;
    return (
      other.length === steps.length &&
      other.every((step, i) => step.equals(steps[i]))
    );
  }

  private static validateName(name: string): InvalidIndexForecastError | null {
    return name.length
      ? null
      : new InvalidIndexForecastError('Informe o nome da previsão.');
  }

  private static validateSteps(
    index: EEconomicIndex,
    steps: readonly ForecastStep[],
  ): InvalidIndexForecastError | null {
    if (steps.length === 0) {
      return new InvalidIndexForecastError(
        'Informe ao menos uma mudança prevista.',
      );
    }
    const limit = IndexForecast.STEP_LIMIT;
    if (steps.length > limit) {
      return new InvalidIndexForecastError(
        `Uma previsão tem no máximo ${limit} mudanças.`,
        { limit },
      );
    }

    const convention = INDEX_VALUE_CONVENTIONS[index];
    for (const [i, step] of steps.entries()) {
      const invalid = convention.validateStep(step);
      if (invalid) return invalid;
      if (i > 0 && steps[i - 1].startDate.equals(step.startDate)) {
        return new InvalidIndexForecastError(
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
