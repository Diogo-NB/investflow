import {
  CalendarDate,
  CalendarDateRange,
  AggregateRoot,
  generateUuid,
  Result,
  Revision,
  UtcInstant,
} from '@investflow/shared-domain';
import { CurveForecast } from './curve-forecast.vo';
import { CurveInterval } from './curve-interval.vo';
import {
  CurveCoverageError,
  CurveIntervalGapError,
  CurveRevisionConflictError,
  InvalidCurveError,
} from './curve.error';
import {
  CurveCreated,
  CurveDeleted,
  CurveDetailsChanged,
  CurveForecastSurveyApplied,
  CurveValuesChanged,
} from './curve.events';
import { EEconomicIndex } from './economic-index.enum';
import {
  INDEX_VALUE_CONVENTIONS,
  PublishedCurveValue,
  SurveyedIndexMedian,
} from './index-value-convention.domain-service';
import { IndexValue } from './index-value.vo';

export interface CurveContent {
  readonly name: string;
  readonly description: string | null;
  readonly intervals: readonly CurveInterval[];
}

// Changed only by behavior methods; readonly fields never change.
interface CurveProps {
  // Fixes the value convention.
  readonly index: EEconomicIndex;
  readonly ownerId: string | null;
  name: string;
  description: string | null;
  intervals: readonly CurveInterval[];
  // Starts after the last interval; only curves that follow published values
  // have one.
  forecast: CurveForecast | null;
  deletedAt: UtcInstant | null;
}

export type CreateCurveProps = Pick<
  CurveProps,
  'index' | 'ownerId' | 'name' | 'intervals'
> & { readonly description?: string | null };

export type ReconstituteCurveProps = CurveProps & {
  readonly id: string;
  readonly revision: number;
  readonly valuesRevision: number;
};

export type CurveEdit = Partial<CurveContent>;

export type CurveContentError = InvalidCurveError | CurveIntervalGapError;

export class Curve extends AggregateRoot {
  private constructor(
    id: string,
    private readonly props: CurveProps,
    revision: Revision,
    // Raised only by changes to what a calculation reads, so results stay
    // current across renames.
    private readonly valuesRevisionTracker: Revision,
  ) {
    super(id, revision);
  }

  static create(
    props: CreateCurveProps,
    occurredAt: UtcInstant,
  ): Result<Curve, CurveContentError> {
    const content = Curve.normalize({
      name: props.name,
      description: props.description ?? null,
      intervals: props.intervals,
    });
    const invalid = Curve.validate(props.index, content);
    if (invalid) return Result.err(invalid);

    const curve = new Curve(
      generateUuid(),
      {
        ...content,
        index: props.index,
        ownerId: props.ownerId,
        forecast: null,
        deletedAt: null,
      },
      Revision.initial(),
      Revision.initial(),
    );
    return Result.ok(curve.apply(new CurveCreated(curve.id, occurredAt)));
  }

  static reconstitute(props: ReconstituteCurveProps): Curve {
    const { id, revision, valuesRevision, ...state } = props;
    const intervals = sortIntervals(state.intervals);
    return new Curve(
      id,
      {
        ...state,
        intervals,
        // A version that knows no forecasts may have added intervals over it.
        forecast:
          state.forecast &&
          INDEX_VALUE_CONVENTIONS[state.index].forecastAfter(
            intervals[intervals.length - 1],
            state.forecast,
          ),
      },
      Revision.restore(revision),
      Revision.restore(valuesRevision),
    );
  }

  get valuesRevision(): number {
    return this.valuesRevisionTracker.value;
  }

  get index(): EEconomicIndex {
    return this.props.index;
  }

  get ownerId(): string | null {
    return this.props.ownerId;
  }

  get name(): string {
    return this.props.name;
  }

  get description(): string | null {
    return this.props.description;
  }

  get intervals(): readonly CurveInterval[] {
    return [...this.props.intervals];
  }

  // A curve always has an interval; intervals are sorted by start.
  get firstInterval(): CurveInterval {
    return this.props.intervals[0];
  }

  get lastInterval(): CurveInterval {
    return this.props.intervals[this.props.intervals.length - 1];
  }

  get forecast(): CurveForecast | null {
    return this.props.forecast;
  }

  // The value of every date after the last interval and the forecast.
  get heldValue(): IndexValue {
    return (this.props.forecast ?? this).lastInterval.value;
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

  assertRevision(expected: number): Result<this, CurveRevisionConflictError> {
    return expected === this.revision
      ? Result.ok(this)
      : Result.err(new CurveRevisionConflictError(this.id, expected));
  }

  // A private copy for the actor, including of a system curve. In the copy a
  // forecast is an assumption of the actor's, to edit like any other.
  duplicateFor(
    ownerId: string | null,
    occurredAt: UtcInstant,
  ): Result<Curve, CurveContentError> {
    return Curve.create(
      {
        index: this.props.index,
        ownerId,
        name: `${this.props.name} (cópia)`,
        description: this.props.description,
        intervals: [
          ...this.props.intervals,
          ...(this.props.forecast?.intervals ?? []),
        ],
      },
      occurredAt,
    );
  }

  edit(
    edit: CurveEdit,
    occurredAt: UtcInstant,
  ): Result<this, CurveContentError> {
    const content = Curve.normalize({
      name: edit.name ?? this.props.name,
      description:
        edit.description === undefined
          ? this.props.description
          : edit.description,
      intervals: edit.intervals ?? this.props.intervals,
    });
    const invalid = Curve.validate(this.props.index, content);
    if (invalid) return Result.err(invalid);

    const valuesChanged = !this.hasIntervals(content.intervals);
    const detailsChanged =
      content.name !== this.props.name ||
      content.description !== this.props.description;
    if (!valuesChanged && !detailsChanged) return Result.ok(this);

    this.props.name = content.name;
    this.props.description = content.description;
    this.setValues(content.intervals, this.props.forecast);
    this.revisionTracker.increment();
    if (valuesChanged) {
      this.valuesRevisionTracker.increment();
      this.apply(new CurveValuesChanged(this.id, occurredAt));
    }
    if (detailsChanged)
      this.apply(new CurveDetailsChanged(this.id, occurredAt));
    return Result.ok(this);
  }

  // Sorted by date. Dates up to the curve's end are ignored, so a redelivered
  // or late value changes nothing.
  applyPublishedValues(
    values: readonly PublishedCurveValue[],
    occurredAt: UtcInstant,
  ): Result<this, CurveContentError> {
    const newer = values.filter(({ referenceDate }) =>
      referenceDate.isAfter(this.lastInterval.range.end),
    );
    if (newer.length === 0) return Result.ok(this);

    const convention = INDEX_VALUE_CONVENTIONS[this.props.index];
    const intervals = [...this.props.intervals];
    for (const published of newer) {
      const last = intervals[intervals.length - 1];
      intervals.splice(-1, 1, ...convention.continueInterval(last, published));
    }

    const invalid = Curve.validate(this.props.index, {
      ...this.props,
      intervals,
    });
    if (invalid) return Result.err(invalid);
    this.replaceValues(intervals, this.props.forecast, occurredAt);
    return Result.ok(this);
  }

  // A survey no newer than the forecast's is ignored, so a redelivered or late
  // one changes nothing.
  applyForecastSurvey(
    surveyDate: CalendarDate,
    medians: readonly SurveyedIndexMedian[],
    occurredAt: UtcInstant,
  ): Result<this, CurveContentError> {
    const { index, forecast: current } = this.props;
    if (this.props.ownerId !== null) {
      return Result.err(
        new InvalidCurveError(
          'Só as curvas do sistema seguem a previsão do mercado.',
        ),
      );
    }
    if (current?.surveyDate.isOnOrAfter(surveyDate)) return Result.ok(this);

    const convention = INDEX_VALUE_CONVENTIONS[index];
    const intervals = convention.forecastIntervals(medians);
    if (intervals.length === 0) {
      return Result.err(
        new InvalidCurveError('A pesquisa não tem previsões para esta curva.', {
          surveyDate: surveyDate.toIsoString(),
        }),
      );
    }
    const { lastInterval } = this;
    const forecast = convention.forecastAfter(
      lastInterval,
      CurveForecast.of(surveyDate, intervals),
    );
    // The periods between are published, but have not arrived yet.
    const missing =
      forecast &&
      convention.missingBetween(lastInterval, forecast.firstInterval);
    if (missing) {
      return Result.err(new CurveIntervalGapError(missing.start, missing.end));
    }
    this.replaceValues(this.props.intervals, forecast, occurredAt);
    return Result.ok(
      this.apply(
        new CurveForecastSurveyApplied(
          this.id,
          index,
          surveyDate,
          medians,
          occurredAt,
        ),
      ),
    );
  }

  delete(at: UtcInstant): this {
    if (this.props.deletedAt) return this;
    this.props.deletedAt = at;
    this.revisionTracker.increment();
    return this.apply(new CurveDeleted(this.id, at));
  }

  // What the index was worth over one of its periods: a day of a rate, or a
  // month of a variation.
  valueOver(period: CalendarDateRange): Result<IndexValue, CurveCoverageError> {
    const interval = this.findInterval(period.start);
    return interval
      ? Result.ok(interval.value)
      : Result.err(new CurveCoverageError(this.id, [period]));
  }

  // Fails with every period that has no value. Those that follow one another
  // in the list form a single gap, whatever days lie between them.
  checkCoverage(
    periods: readonly CalendarDateRange[],
  ): Result<void, CurveCoverageError> {
    const gaps: CalendarDateRange[] = [];
    let openGap: CalendarDateRange | null = null;
    for (const period of periods) {
      if (this.findInterval(period.start)) {
        openGap = null;
        continue;
      }
      if (openGap) gaps.pop();
      openGap = CalendarDateRange.of((openGap ?? period).start, period.end);
      gaps.push(openGap);
    }
    return gaps.length
      ? Result.err(new CurveCoverageError(this.id, gaps))
      : Result.ok(undefined);
  }

  override markPersisted(): this {
    this.valuesRevisionTracker.markPersisted();
    return super.markPersisted();
  }

  private hasIntervals(other: readonly CurveInterval[]): boolean {
    const { intervals } = this.props;
    return (
      other.length === intervals.length &&
      other.every((interval, i) => interval.equals(intervals[i]))
    );
  }

  // Published values replace the forecast of the dates they decide.
  private setValues(
    intervals: readonly CurveInterval[],
    forecast: CurveForecast | null,
  ): void {
    this.props.intervals = intervals;
    this.props.forecast =
      forecast &&
      INDEX_VALUE_CONVENTIONS[this.props.index].forecastAfter(
        this.lastInterval,
        forecast,
      );
  }

  // Results stay current when every date keeps the value the curve already
  // assumed for it, such as a published value equal to the forecast or held one.
  private replaceValues(
    intervals: readonly CurveInterval[],
    forecast: CurveForecast | null,
    occurredAt: UtcInstant,
  ): void {
    const assumed = this.valueChanges();
    this.setValues(intervals, forecast);
    this.revisionTracker.increment();

    const current = this.valueChanges();
    const isUnchanged =
      current.length === assumed.length &&
      current.every(
        ({ range, value }, i) =>
          range.start.equals(assumed[i].range.start) &&
          value.equals(assumed[i].value),
      );
    if (isUnchanged) return;
    this.valuesRevisionTracker.increment();
    this.apply(new CurveValuesChanged(this.id, occurredAt));
  }

  // The intervals that start with a value other than the one before.
  private valueChanges(): readonly CurveInterval[] {
    const { intervals, forecast } = this.props;
    return [...intervals, ...(forecast?.intervals ?? [])].filter(
      ({ value }, i, all) => i === 0 || !value.equals(all[i - 1].value),
    );
  }

  // After the last interval comes the forecast, whose last value, or the last
  // interval's when there is none, holds onwards.
  private findInterval(reference: CalendarDate): CurveInterval | undefined {
    const { forecast } = this.props;
    const intervals =
      forecast && reference.isAfter(this.lastInterval.range.end)
        ? forecast.intervals
        : this.props.intervals;
    const last = intervals[intervals.length - 1];
    if (reference.isAfter(last.range.end)) return last;

    let low = 0;
    let high = intervals.length - 1;
    while (low <= high) {
      const middle = Math.floor((low + high) / 2);
      const interval = intervals[middle];
      if (reference.isBefore(interval.range.start)) high = middle - 1;
      else if (reference.isAfter(interval.range.end)) low = middle + 1;
      else return interval;
    }
    return undefined;
  }

  private static normalize(content: CurveContent): CurveContent {
    return {
      name: content.name.trim(),
      description: content.description?.trim() || null,
      intervals: sortIntervals(content.intervals),
    };
  }

  private static validate(
    index: EEconomicIndex,
    { name, intervals }: CurveContent,
  ): CurveContentError | null {
    if (!name.length) {
      return new InvalidCurveError('Informe o nome da curva.');
    }
    if (intervals.length === 0) {
      return new InvalidCurveError('Informe ao menos um intervalo.');
    }

    const convention = INDEX_VALUE_CONVENTIONS[index];
    for (let i = 0; i < intervals.length; i++) {
      const invalid = convention.validateInterval(intervals[i]);
      if (invalid) return invalid;
      if (i > 0 && intervals[i - 1].range.overlaps(intervals[i].range)) {
        return new InvalidCurveError('Os intervalos não podem se sobrepor.', {
          start: intervals[i].range.start.toIsoString(),
        });
      }
    }
    for (let i = 1; i < intervals.length; i++) {
      const missing = convention.missingBetween(intervals[i - 1], intervals[i]);
      if (missing) return new CurveIntervalGapError(missing.start, missing.end);
    }
    return null;
  }
}

function sortIntervals(
  intervals: readonly CurveInterval[],
): readonly CurveInterval[] {
  return [...intervals].sort(
    (a, b) => a.range.start.daysUntil(b.range.start) * -1,
  );
}
