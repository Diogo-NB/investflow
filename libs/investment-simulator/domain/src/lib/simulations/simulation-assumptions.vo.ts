import { CalendarDate, ValueObject } from '@investflow/shared-domain';
import {
  AssumedCurveValues,
  SurveyedForecast,
} from '../curves/assumed-curve-values.vo';
import type { EEconomicIndex } from '../curves/economic-index.enum';
import type { CustodyFeePolicy } from '../custody/custody-fee-policy.domain-service';
import { Indexation } from '../offers/terms/indexation/indexation.vo';
import type { RemunerationTerms } from '../offers/terms/remuneration/remuneration-terms.vo';
import { TITLE_TYPE_RULES } from '../offers/title-type-rules';
import type { ETitleType } from '../offers/title-type.enum';

export interface SimulationAssumptionsProps {
  readonly titleType: ETitleType;
  readonly remuneration: RemunerationTerms;
  readonly maturityDate: CalendarDate;
  readonly curve: {
    readonly index: EEconomicIndex;
    readonly lastDeclaredDate: CalendarDate;
    readonly forecast: SurveyedForecast | null;
  } | null;
}

// What calculating a simulation on its current terms takes for granted: the
// contract that ties the title to its index, the values its curve does not
// declare, and the fee for keeping the title, as if the investor had no other. The last result may rest on others until it is calculated again.
export class SimulationAssumptions extends ValueObject<SimulationAssumptions> {
  private constructor(
    // Null for a fixed rate.
    readonly indexation: Indexation | null,
    // Null without a curve.
    readonly assumedValues: AssumedCurveValues | null,
    // Null when keeping the title costs nothing.
    readonly custodyFee: CustodyFeePolicy | null,
  ) {
    super();
  }

  static of({
    titleType,
    remuneration,
    maturityDate,
    curve,
  }: SimulationAssumptionsProps): SimulationAssumptions {
    return new SimulationAssumptions(
      remuneration.indexationUntil(maturityDate),
      curve &&
        AssumedCurveValues.of({
          lastDeclaredDate: curve.lastDeclaredDate,
          forecast: curve.forecast,
          // By the curve's own index. It is the title's too, unless the offer
          // changed to another: nothing is calculated then, and this is what a
          // title of the curve's index would read.
          lastDateRead: Indexation.underB3Default(curve.index, maturityDate)
            .lastValuePeriod.end,
        }),
      TITLE_TYPE_RULES[titleType].remunerations.ruleFor(remuneration)
        ?.custodyFee ?? null,
    );
  }

  equals(other: SimulationAssumptions): boolean {
    return (
      ValueObject.areEqual(this.indexation, other.indexation) &&
      ValueObject.areEqual(this.assumedValues, other.assumedValues) &&
      this.custodyFee === other.custodyFee
    );
  }
}
