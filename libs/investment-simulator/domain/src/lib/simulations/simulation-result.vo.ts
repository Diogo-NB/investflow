import {
  CalendarDate,
  InputFingerprint,
  UtcInstant,
  ValueObject,
} from '@investflow/shared-domain';
import { InvestmentProjection } from '../calculations/investment-projection.vo';
import type { IndexValuePath } from '../index-value-paths/index-value-path.vo';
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

// A user's own curve has a revision for all its values. On a forecast they come
// from two aggregates that change without changing what a title reads, so the
// values themselves tell.
export type IndexValuesVersion =
  | { readonly kind: 'CURVE'; readonly valuesRevision: number }
  | { readonly kind: 'FORECAST'; readonly path: IndexValuePath };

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
      ...(offer && indexValues?.kind === 'FORECAST'
        ? {
            indexValues: SimulationResult.valuesRead(
              indexValues.path,
              investmentDate,
              offer.maturityDate,
            ),
          }
        : {
            curveValues:
              indexValues?.kind === 'CURVE' ? indexValues.valuesRevision : null,
          }),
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
    path: IndexValuePath,
    investmentDate: CalendarDate,
    maturityDate: CalendarDate,
  ): string {
    const indexation = Indexation.underB3Default(path.index, maturityDate);
    return path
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
