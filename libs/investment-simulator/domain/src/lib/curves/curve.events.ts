import { CalendarDate, UtcInstant } from '@investflow/shared-domain';
import { InvestmentSimulatorEvent } from '../investment-simulator.event';
import { EEconomicIndex } from './economic-index.enum';
import type { SurveyedIndexMedian } from './index-value-convention.domain-service';

export class CurveCreated extends InvestmentSimulatorEvent {
  readonly eventType = 'CurveCreated';
  readonly aggregateType = 'Curve';

  constructor(curveId: string, occurredAt: UtcInstant) {
    super(curveId, occurredAt);
  }
}

export class CurveValuesChanged extends InvestmentSimulatorEvent {
  readonly eventType = 'CurveValuesChanged';
  readonly aggregateType = 'Curve';

  constructor(curveId: string, occurredAt: UtcInstant) {
    super(curveId, occurredAt);
  }
}

// The curve took values published after its last one, even when they are the
// ones it assumed. Carries where it ended, which nothing says afterwards: the
// titles that matured by then read none of them.
export class CurvePublishedValuesApplied extends InvestmentSimulatorEvent {
  readonly eventType = 'CurvePublishedValuesApplied';
  readonly aggregateType = 'Curve';
  readonly previousPublishedThrough: string;

  constructor(
    curveId: string,
    previousPublishedThrough: CalendarDate,
    occurredAt: UtcInstant,
  ) {
    super(curveId, occurredAt);
    this.previousPublishedThrough = previousPublishedThrough.toIsoString();
  }
}

// The curve took a newer survey, even when no date's value changed. Carries the
// medians as surveyed, because a curve that follows this one applies them after
// its own last published value.
export class CurveForecastSurveyApplied extends InvestmentSimulatorEvent {
  readonly eventType = 'CurveForecastSurveyApplied';
  readonly aggregateType = 'Curve';
  readonly index: `${EEconomicIndex}`;
  readonly surveyDate: string;
  readonly medians: readonly {
    readonly startDate: string;
    readonly endDate: string;
    readonly value: string;
  }[];

  constructor(
    curveId: string,
    index: EEconomicIndex,
    surveyDate: CalendarDate,
    medians: readonly SurveyedIndexMedian[],
    occurredAt: UtcInstant,
  ) {
    super(curveId, occurredAt);
    this.index = index;
    this.surveyDate = surveyDate.toIsoString();
    this.medians = medians.map(({ period, value }) => ({
      startDate: period.start.toIsoString(),
      endDate: period.end.toIsoString(),
      value: value.value.toFixed(),
    }));
  }
}

export class CurveDetailsChanged extends InvestmentSimulatorEvent {
  readonly eventType = 'CurveDetailsChanged';
  readonly aggregateType = 'Curve';

  constructor(curveId: string, occurredAt: UtcInstant) {
    super(curveId, occurredAt);
  }
}

export class CurveDeleted extends InvestmentSimulatorEvent {
  readonly eventType = 'CurveDeleted';
  readonly aggregateType = 'Curve';

  constructor(curveId: string, occurredAt: UtcInstant) {
    super(curveId, occurredAt);
  }
}
