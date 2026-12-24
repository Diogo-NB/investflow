import {
  CalendarDate,
  InputFingerprint,
  UtcInstant,
  ValueObject,
} from '@investflow/shared-domain';
import { InvestmentProjection } from '../calculations/investment-projection.vo';
import type { EEconomicIndex } from '../curves/economic-index.enum';
import { Indexation } from '../offers/terms/indexation/indexation.vo';
import { TITLE_TYPE_RULES } from '../offers/title-type-rules';
import { ETitleType } from '../offers/title-type.enum';

// The versions a simulation's calculation depends on, as read sides hold them
// without loading the aggregates.
export interface SimulationPremiseVersions {
  readonly simulationRevision: number;
  // Null when the offer could not be read.
  readonly offer: {
    readonly titleType: ETitleType;
    readonly termsRevision: number;
    readonly maturityDate: CalendarDate;
  } | null;
  // Null without an index, or when its values could not be read.
  readonly indexValues: IndexValuesVersion | null;
  readonly investmentDate: CalendarDate;
}

// A curve's revision covers its published values. A user's forecast does not
// have them, so their last date tells one version from another.
export type IndexValuesVersion =
  | { readonly kind: 'CURVE'; readonly valuesRevision: number }
  | {
      readonly kind: 'USER_FORECAST';
      readonly valuesRevision: number;
      readonly index: EEconomicIndex;
      readonly publishedThrough: CalendarDate;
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

  // The only place that says what a simulation's calculation depends on.
  static inputFingerprintFor(
    premises: SimulationPremiseVersions,
  ): InputFingerprint {
    const { simulationRevision, offer, indexValues, investmentDate } = premises;
    return InputFingerprint.of(1, {
      simulation: simulationRevision,
      offerTerms: offer?.termsRevision ?? null,
      ...(indexValues?.kind === 'USER_FORECAST'
        ? {
            userForecastValues: indexValues.valuesRevision,
            publishedThrough: SimulationResult.lastPublishedDateRead(
              indexValues,
              offer,
            ),
          }
        : { curveValues: indexValues?.valuesRevision ?? null }),
      methodology: offer
        ? TITLE_TYPE_RULES[offer.titleType].methodologyVersionFor(
            investmentDate,
          )
        : null,
    });
  }

  // A value published after the last one the title reads changes no figure, so
  // finished results stay current.
  private static lastPublishedDateRead(
    {
      index,
      publishedThrough,
    }: { index: EEconomicIndex; publishedThrough: CalendarDate },
    offer: SimulationPremiseVersions['offer'],
  ): string {
    const lastDateRead =
      offer &&
      Indexation.underB3Default(index, offer.maturityDate).lastValuePeriod.end;
    return (
      lastDateRead?.isBefore(publishedThrough) ? lastDateRead : publishedThrough
    ).toIsoString();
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
