import type { Mocked } from 'vitest';
import {
  Curve,
  CurveInterval,
  EEconomicIndex,
  ForecastStep,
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
import {
  IndexForecastInUse,
  IndexForecastsInUseReader,
} from '../index-forecasts-in-use-reader.port';
import { ReportForecastsChangedByPublicationCommand } from './report-forecasts-changed-by-publication.command';
import { ReportForecastsChangedByPublicationUseCase } from './report-forecasts-changed-by-publication.use-case';

const NOW = UtcInstant.ofIso('2026-12-24T12:00:00Z');
const { CDI } = EEconomicIndex;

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

const forecast = (id: string, startDate: string, value: string) => ({
  id,
  index: CDI,
  steps: [ForecastStep.of(CalendarDate.of(startDate), IndexValue.of(value))],
});

function setup(inUse: Result<readonly IndexForecastInUse[], AppError>) {
  const findByIndex = vi.fn().mockResolvedValue(inUse);
  const events = { record: vi.fn() } as Mocked<DomainEventRecorder>;
  const useCase = new ReportForecastsChangedByPublicationUseCase(
    { findById: async () => Result.ok(CURVE) } as unknown as CurveRepository,
    { findByIndex } satisfies IndexForecastsInUseReader,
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
  return { findByIndex, events, execute };
}

describe('ReportForecastsChangedByPublicationUseCase', () => {
  it('raises one event for each forecast whose values changed', async () => {
    const { findByIndex, events, execute } = setup(
      Result.ok([
        forecast('expected-it', '2026-12-23', '0.134'),
        forecast('expected-later', '2027-08-05', '0.134'),
        forecast('expected-another', '2026-12-23', '0.13'),
      ]),
    );

    expect((await execute()).value).toBe(2);

    expect(findByIndex).toHaveBeenCalledWith(CDI);
    const recorded = events.record.mock.calls.flat();
    expect(recorded).toEqual([
      expect.any(IndexForecastValuesChanged),
      expect.any(IndexForecastValuesChanged),
    ]);
    expect(recorded.map(({ aggregateId }) => aggregateId)).toEqual([
      'expected-later',
      'expected-another',
    ]);
  });

  it('returns a failed read so the queue retries', async () => {
    const failure = new AppError('Falhou.', {
      code: EAppErrorCode.REPOSITORY_FIND_FAILED,
      kind: 'infrastructure',
    });

    expect((await setup(Result.err(failure)).execute()).error).toBe(failure);
  });
});
