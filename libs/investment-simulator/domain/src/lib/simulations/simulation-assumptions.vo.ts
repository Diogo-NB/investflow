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
  // Null for a fixed rate, and when a user's forecast is followed instead.
  readonly curve: {
    readonly index: EEconomicIndex;
    readonly lastDeclaredDate: CalendarDate;
    readonly forecast: SurveyedForecast | null;
  } | null;
  // Null when none is followed.
  readonly userForecast: {
    readonly index: EEconomicIndex;
    readonly publishedThrough: CalendarDate;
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
    // The first date read whose value comes from the user's forecast, which
    // repeats the last published one until its first step. Null without a
    // forecast, and when every value read is published.
    readonly userForecastUsedFrom: CalendarDate | null,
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
    userForecast,
  }: SimulationAssumptionsProps): SimulationAssumptions {
    return new SimulationAssumptions(
      remuneration.indexationUntil(maturityDate),
      curve &&
        AssumedCurveValues.of({
          lastDeclaredDate: curve.lastDeclaredDate,
          forecast: curve.forecast,
          lastDateRead: lastDateRead(curve.index, maturityDate),
        }),
      userForecast &&
      lastDateRead(userForecast.index, maturityDate).isAfter(
        userForecast.publishedThrough,
      )
        ? userForecast.publishedThrough.addDays(1)
        : null,
      TITLE_TYPE_RULES[titleType].remunerations.ruleFor(remuneration)
        ?.custodyFee ?? null,
    );
  }

  equals(other: SimulationAssumptions): boolean {
    return (
      ValueObject.areEqual(this.indexation, other.indexation) &&
      ValueObject.areEqual(this.assumedValues, other.assumedValues) &&
      ValueObject.areEqual(
        this.userForecastUsedFrom,
        other.userForecastUsedFrom,
      ) &&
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
