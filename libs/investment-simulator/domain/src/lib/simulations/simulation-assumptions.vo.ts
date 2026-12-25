import { CalendarDate, ValueObject } from '@investflow/shared-domain';
import type { EEconomicIndex } from '../index-histories/economic-index.enum';
import type { CustodyFeePolicy } from '../custody/custody-fee-policy.domain-service';
import {
  type AssumedForecast,
  AssumedIndexValues,
} from '../index-values-used/assumed-index-values.vo';
import { Indexation } from '../offers/terms/indexation/indexation.vo';
import type { RemunerationTerms } from '../offers/terms/remuneration/remuneration-terms.vo';
import { TITLE_TYPE_RULES } from '../offers/title-type-rules';
import type { ETitleType } from '../offers/title-type.enum';

export interface SimulationAssumptionsProps {
  readonly titleType: ETitleType;
  readonly remuneration: RemunerationTerms;
  readonly maturityDate: CalendarDate;
  // Null for a fixed rate.
  readonly indexValues: {
    readonly index: EEconomicIndex;
    readonly lastPublishedDate: CalendarDate;
    readonly forecast: AssumedForecast;
  } | null;
}

// What calculating a simulation on its current terms takes for granted: the
// contract that ties the title to its index, the values of it that are not
// published, and the fee for keeping the title, as if the investor had no other.
// The last result may rest on others until it is calculated again.
export class SimulationAssumptions extends ValueObject<SimulationAssumptions> {
  private constructor(
    // Null for a fixed rate.
    readonly indexation: Indexation | null,
    // Null for a fixed rate.
    readonly assumedValues: AssumedIndexValues | null,
    // Null when keeping the title costs nothing.
    readonly custodyFee: CustodyFeePolicy | null,
  ) {
    super();
  }

  static of({
    titleType,
    remuneration,
    maturityDate,
    indexValues,
  }: SimulationAssumptionsProps): SimulationAssumptions {
    return new SimulationAssumptions(
      remuneration.indexationUntil(maturityDate),
      indexValues &&
        AssumedIndexValues.of({
          lastPublishedDate: indexValues.lastPublishedDate,
          forecast: indexValues.forecast,
          lastDateRead: lastDateRead(indexValues.index, maturityDate),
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

// By the index of the values chosen. It is the title's too, unless the offer
// changed to another: nothing is calculated then, and this is what a title of
// that index would read.
function lastDateRead(
  index: EEconomicIndex,
  maturityDate: CalendarDate,
): CalendarDate {
  return Indexation.underB3Default(index, maturityDate).lastValuePeriod.end;
}
