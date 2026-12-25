import {
  CalendarDate,
  InputFingerprint,
  UtcInstant,
  ValueObject,
} from '@investflow/shared-domain';
import { InvestmentProjection } from '../calculations/investment-projection.vo';
import { TITLE_TYPE_RULES } from '../offers/title-type-rules';
import { ETitleType } from '../offers/title-type.enum';

// What a simulation says it is calculated from.
export interface SimulationReferences {
  readonly revision: number;
  readonly investmentDate: CalendarDate;
  readonly forecastId: string | null;
}

// What was found of it, as aggregates or as read sides select it; null for what
// was deleted and for what the simulation does not refer to.
export interface FoundPremises {
  readonly offer: {
    readonly titleType: ETitleType;
    readonly termsRevision: number;
  } | null;
  readonly ownTerms?: { readonly titleType: ETitleType } | null;
  readonly forecast: { readonly valuesRevision: number } | null;
}

const NOTHING_FOUND: FoundPremises = { offer: null, forecast: null };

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
    { revision, investmentDate, forecastId }: SimulationReferences,
    found: FoundPremises,
  ): InputFingerprint {
    const titleType = found.ownTerms?.titleType ?? found.offer?.titleType;
    const isComplete =
      titleType !== undefined &&
      (found.forecast !== null || forecastId === null);
    const { offer, forecast } = isComplete ? found : NOTHING_FOUND;
    return InputFingerprint.of(1, {
      simulation: revision,
      offerTerms: offer?.termsRevision ?? null,
      // Also rises when a published value changes what is read on the forecast,
      // so the published values need no entry of their own.
      forecastValues: forecast?.valuesRevision ?? null,
      methodology: isComplete
        ? TITLE_TYPE_RULES[titleType].methodologyVersionFor(investmentDate)
        : null,
    });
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
