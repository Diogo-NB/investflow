import type { Mocked } from 'vitest';
import {
  Curve,
  CurveInterval,
  EEconomicIndex,
  ForecastStep,
  IndexForecast,
  IndexForecastValuesChanged,
  IndexValue,
} from '@investflow/investment-simulator-domain';
import { Clock } from '@investflow/shared-application';
import {
  AppError,
  CalendarDate,
  CalendarDateRange,
  DomainEventRecorder,
  EAppErrorCode,
  Result,
  UtcInstant,
} from '@investflow/shared-domain';
import { CurveRepository } from '../../curves/curve.repository';
import { indexForecastFixture } from '../shared/index-forecast-fixture';
import { ReportForecastsChangedByPublicationCommand } from './report-forecasts-changed-by-publication.command';
import { ReportForecastsChangedByPublicationUseCase } from './report-forecasts-changed-by-publication.use-case';

const NOW = UtcInstant.ofIso('2026-12-24T12:00:00Z');
const { CDI, SELIC } = EEconomicIndex;

const interval = (start: string, end: string, value: string) =>
  CurveInterval.create(
    CalendarDateRange.of(CalendarDate.of(start), CalendarDate.of(end)),
    IndexValue.of(value),
  );

// Published through 23 December, when the rate moved to 13.40%.
const CURVE = Curve.create(
  {
    ownerId: null,
    index: CDI,
    name: 'CDI',
    intervals: [
      interval('2026-01-02', '2026-12-22', '0.1365'),
      interval('2026-12-23', '2026-12-23', '0.134'),
    ],
  },
  NOW,
).value;

const forecast = (startDate: string, value: string, index = CDI) =>
  IndexForecast.create({
    ownerId: 'user-1',
    index,
    name: 'Queda lenta',
    steps: [ForecastStep.of(CalendarDate.of(startDate), IndexValue.of(value))],
    publishedThrough: CalendarDate.of('2026-12-22'),
  }).value.markPersisted();

function setup(...inUse: readonly IndexForecast[]) {
  const { forecastRepository } = indexForecastFixture(vi.fn, ...inUse);
  const events = { record: vi.fn() } as Mocked<DomainEventRecorder>;
  const useCase = new ReportForecastsChangedByPublicationUseCase(
    { findById: async () => Result.ok(CURVE) } as unknown as CurveRepository,
    forecastRepository,
    events,
    { now: () => NOW } as unknown as Clock,
  );
  const execute = () =>
    useCase.execute(
      ReportForecastsChangedByPublicationCommand.fromRequest({
        curveId: CURVE.id,
        previousPublishedThrough: '2026-12-22',
      }),
    );
  return { forecastRepository, events, execute };
}

describe('ReportForecastsChangedByPublicationUseCase', () => {
  it('raises one event for each forecast whose values changed, saving none', async () => {
    const expectedIt = forecast('2026-12-23', '0.134');
    const expectedLater = forecast('2027-08-05', '0.134');
    const expectedAnother = forecast('2026-12-23', '0.13');
    const ofAnotherIndex = forecast('2026-12-23', '0.13', SELIC);
    const { forecastRepository, events, execute } = setup(
      expectedIt,
      expectedLater,
      expectedAnother,
      ofAnotherIndex,
    );

    expect((await execute()).value).toBe(2);

    const recorded = events.record.mock.calls.flat();
    expect(recorded).toEqual([
      expect.any(IndexForecastValuesChanged),
      expect.any(IndexForecastValuesChanged),
    ]);
    expect(recorded.map(({ aggregateId }) => aggregateId)).toEqual([
      expectedLater.id,
      expectedAnother.id,
    ]);
    expect(forecastRepository.save).not.toHaveBeenCalled();
  });

  it('returns a failed read so the queue retries', async () => {
    const failure = new AppError('Falhou.', {
      code: EAppErrorCode.REPOSITORY_FIND_FAILED,
      kind: 'infrastructure',
    });

    const { forecastRepository, events, execute } = setup();
    vi.spyOn(forecastRepository, 'findInUseByIndex').mockResolvedValue(
      Result.err(failure) as never,
    );

    expect((await execute()).error).toBe(failure);
    expect(events.record).not.toHaveBeenCalled();
  });
});
