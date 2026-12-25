import {
  BusinessDayCalendar,
  CalendarDate,
  CalendarDateRange,
  CalendarMonth,
  UtcInstant,
} from '@investflow/shared-domain';
import { IndexValueInterval } from '../../index-histories/index-value-interval.vo';
import { EEconomicIndex } from '../../index-histories/economic-index.enum';
import { INDEX_VALUE_CONVENTIONS } from '../../index-histories/index-value-convention.domain-service';
import { IndexValue } from '../../index-histories/index-value.vo';
import {
  IndexValuesUsedBuilder,
  type PublishedIndexIntervals,
} from '../../index-values-used/index-values-used-builder.domain-service';
import { ForecastStep } from '../forecast-step.vo';
import { IndexForecast } from '../index-forecast.aggregate';

const AT = UtcInstant.ofIso('2026-12-24T12:00:00Z');
const START = CalendarDate.of('2026-01-01');
const VALUES = ['0.1365', '0.12', '0.09'].map((value) => IndexValue.of(value));

const { CDI, IPCA } = EEconomicIndex;
type SimulatedIndex = typeof CDI | typeof IPCA;

// The same numbers in every run.
function randomNumbers(seed: number) {
  let state = seed;
  const next = () =>
    (state = (state * 1103515245 + 12345) % 2147483648) / 2147483648;
  const below = (limit: number) => Math.floor(next() * limit);
  return {
    next,
    below,
    pick: <T>(values: readonly T[]) => values[below(values.length)],
  };
}

const lastDateOf = ({ intervals }: PublishedIndexIntervals) =>
  intervals[intervals.length - 1].range.end;

// The next day of a rate, or month of a variation, to be published.
function nextPeriod(history: PublishedIndexIntervals): CalendarDateRange {
  let date = lastDateOf(history).addDays(1);
  if (history.index === IPCA) return CalendarMonth.containing(date).days;
  while (!BusinessDayCalendar.isBusinessDay(date)) date = date.addDays(1);
  return CalendarDateRange.of(date, date);
}

const valuesRead = (
  history: PublishedIndexIntervals,
  forecast: IndexForecast,
) =>
  IndexValuesUsedBuilder.build(history, forecast)
    .changesFrom(START)
    .map(({ date, value }) => `${date.toIsoString()}=${value.value}`)
    .join();

// One forecast whose index is published while it is edited, with its checks
// waiting in a queue that loses, repeats and reorders them.
class PublicationHistory {
  published = 0;
  lost = 0;
  handled = 0;
  raised = 0;

  private history: PublishedIndexIntervals;
  private readonly forecast: IndexForecast;
  private waitingChecks = 0;
  private readRevision = 1;
  // The values read by the results that recorded the current valuesRevision.
  private readonly read = new Set<string>();

  constructor(
    index: SimulatedIndex,
    private readonly random: ReturnType<typeof randomNumbers>,
  ) {
    this.history = {
      index,
      intervals: [
        IndexValueInterval.create(
          CalendarDateRange.of(START, CalendarDate.of('2026-01-31')),
          VALUES[0],
        ),
      ],
    };
    this.forecast = IndexForecast.create({
      ownerId: 'user-1',
      index,
      name: 'Queda lenta',
      steps: this.randomSteps(),
      publishedThrough: lastDateOf(this.history),
    }).value;
    this.save();
    this.recordResult();
  }

  publish(): void {
    const { random } = this;
    const period = nextPeriod(this.history);
    const value =
      random.next() < 0.85
        ? IndexValuesUsedBuilder.build(this.history, this.forecast).valueOver(
            period,
          ).value
        : random.pick(VALUES);
    const { index, intervals } = this.history;
    this.history = {
      index,
      intervals: [
        ...intervals.slice(0, -1),
        ...INDEX_VALUE_CONVENTIONS[index].continueInterval(
          intervals[intervals.length - 1],
          { referenceDate: period.start, value },
        ).value,
      ],
    };
    this.published++;
    // A simulation calculated before the check is handled.
    this.recordResult();
    if (random.next() < 0.3) this.lost++;
    else this.waitingChecks++;
  }

  editSteps(): void {
    this.forecast.edit({
      actorId: 'user-1',
      steps: this.randomSteps(),
      publishedThrough: lastDateOf(this.history),
      occurredAt: AT,
    });
    this.save();
    this.recordResult();
  }

  // Every check reads the history and the forecast as they are, so a late one and
  // the last one are the same.
  *handleWaitingChecks(): Generator<readonly string[]> {
    while (this.waitingChecks > 0) {
      this.waitingChecks--;
      for (let times = this.random.next() < 0.2 ? 2 : 1; times > 0; times--) {
        const before = this.forecast.valuesRevision;
        this.forecast.applyPublishedValues(this.history, AT);
        this.save();
        this.handled++;
        this.raised += this.forecast.valuesRevision - before;
        this.recordResult();
        yield [...this.read];
      }
    }
  }

  // A revision rises once until the forecast is saved.
  private save(): void {
    this.forecast.markPersisted();
  }

  private recordResult(): void {
    if (this.readRevision !== this.forecast.valuesRevision) this.read.clear();
    this.readRevision = this.forecast.valuesRevision;
    this.read.add(valuesRead(this.history, this.forecast));
  }

  // On dates around the last one published, some already past.
  private randomSteps(): ForecastStep[] {
    const { random, history } = this;
    const last = lastDateOf(history);
    const steps = new Map<string, ForecastStep>();
    for (let count = 1 + random.below(5); count > 0; count--) {
      const date =
        history.index === IPCA
          ? CalendarMonth.containing(last).days.start.addMonths(
              random.below(9) - 3,
            )
          : last.addDays(random.below(24) - 10);
      steps.set(date.toIsoString(), ForecastStep.of(date, random.pick(VALUES)));
    }
    return [...steps.values()];
  }
}

describe('IndexForecast, over random publications', () => {
  it.each([CDI, IPCA] as const)(
    'after any check of the %s, no result with the current revision read other values',
    (index) => {
      const random = randomNumbers(7919);
      const totals = { published: 0, lost: 0, handled: 0, raised: 0 };
      const outdatedUnnoticed: string[] = [];

      for (let run = 0; run < 250; run++) {
        const history = new PublicationHistory(index, random);
        for (let moment = 0; moment < 40; moment++) {
          const event = random.next();
          if (event < 0.6) history.publish();
          else if (event < 0.7) history.editSteps();
          else {
            for (const read of history.handleWaitingChecks()) {
              if (read.length > 1) outdatedUnnoticed.push(`${run}: ${read}`);
            }
          }
        }
        totals.published += history.published;
        totals.lost += history.lost;
        totals.handled += history.handled;
        totals.raised += history.raised;
      }

      expect(outdatedUnnoticed).toEqual([]);
      expect(totals.lost).toBeGreaterThan(1_000);
      expect(totals.raised).toBeGreaterThan(300);
      expect(totals.handled).toBeGreaterThan(5 * totals.raised);
    },
  );
});
