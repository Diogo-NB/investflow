import {
  CalendarDate,
  InputFingerprint,
  UtcInstant,
  ValueObject,
} from '@investflow/shared-domain';
import { InvestmentProjection } from '../calculations/investment-projection.vo';
import {
  type ExpectedIndexSteps,
  IndexValuesUsedBuilder,
  type PublishedIndexValues,
} from '../index-values-used/index-values-used-builder.domain-service';
import type { IndexValuesUsed } from '../index-values-used/index-values-used.vo';
import { Indexation } from '../offers/terms/indexation/indexation.vo';
import { TITLE_TYPE_RULES } from '../offers/title-type-rules';
import { ETitleType } from '../offers/title-type.enum';

// What a simulation says it is calculated from.
export interface SimulationReferences {
  readonly revision: number;
  readonly investmentDate: CalendarDate;
  readonly curveId: string | null;
  readonly forecastId: string | null;
}

// What was found of it, as aggregates or as read sides select it; null for what
// was deleted and for what the simulation does not refer to.
export interface FoundPremises {
  readonly offer: {
    readonly titleType: ETitleType;
    readonly termsRevision: number;
    readonly maturityDate: CalendarDate;
  } | null;
  // With a forecast, the curve with the published values of its index.
  readonly curve:
    | (PublishedIndexValues & { readonly valuesRevision: number })
    | null;
  readonly forecast: ExpectedIndexSteps | null;
}

const NOTHING_FOUND: FoundPremises = {
  offer: null,
  curve: null,
  forecast: null,
};

export interface SimulationResultProps {
  readonly inputFingerprint: InputFingerprint;
  // Its term is the period calculated, which later edits may have changed.
  readonly projection: InvestmentProjection;
  readonly calculatedAt: UtcInstant;
}

export class SimulationResult extends ValueObject<SimulationResult> {
  private constructor(private readonly props: SimulationResultProps) {
    super();
  }

  static create(props: SimulationResultProps): SimulationResult {
    return new SimulationResult({ ...props });
  }

  // The only place that says what a simulation's calculation depends on. With
  // one premise missing, none counts.
  static inputFingerprintFor(
    { revision, investmentDate, curveId, forecastId }: SimulationReferences,
    found: FoundPremises,
  ): InputFingerprint {
    const readsIndex = curveId !== null || forecastId !== null;
    const isComplete =
      found.offer !== null &&
      (found.curve !== null || !readsIndex) &&
      (found.forecast !== null || forecastId === null);
    const { offer, curve, forecast } = isComplete ? found : NOTHING_FOUND;
    return InputFingerprint.of(1, {
      simulation: revision,
      offerTerms: offer?.termsRevision ?? null,
      // A user's own curve has a revision for all its values. On a forecast they
      // come from two aggregates that change without changing what a title
      // reads, so the values themselves tell.
      ...(offer && curve && forecast
        ? {
            indexValues: SimulationResult.valuesRead(
              IndexValuesUsedBuilder.build(curve, forecast),
              investmentDate,
              offer.maturityDate,
            ),
          }
        : { curveValues: curve?.valuesRevision ?? null }),
      methodology: offer
        ? TITLE_TYPE_RULES[offer.titleType].methodologyVersionFor(
            investmentDate,
          )
        : null,
    });
  }

  // The values from the first to the last date the title reads, so a result
  // stays current while they are the same, whatever was published or edited.
  private static valuesRead(
    valuesUsed: IndexValuesUsed,
    investmentDate: CalendarDate,
    maturityDate: CalendarDate,
  ): string {
    const indexation = Indexation.underB3Default(
      valuesUsed.index,
      maturityDate,
    );
    return valuesUsed
      .changesBetween(
        indexation.firstValuePeriodFrom(investmentDate).start,
        indexation.lastValuePeriod.end,
      )
      .map(
        ({ date, value }) => `${date.toIsoString()}=${value.value.toFixed()}`,
      )
      .join(',');
  }

  get inputFingerprint(): InputFingerprint {
    return this.props.inputFingerprint;
  }

  get projection(): InvestmentProjection {
    return this.props.projection;
  }

  get calculatedAt(): UtcInstant {
    return this.props.calculatedAt;
  }

  equals(other: SimulationResult): boolean {
    return (
      this.inputFingerprint.equals(other.inputFingerprint) &&
      this.calculatedAt.equals(other.calculatedAt)
    );
  }
}
