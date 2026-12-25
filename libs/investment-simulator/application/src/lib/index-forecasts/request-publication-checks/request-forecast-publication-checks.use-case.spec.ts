import type { Mocked } from 'vitest';
import {
  EEconomicIndex,
  IndexForecast,
  IndexForecastPublicationCheckRequested,
} from '@investflow/investment-simulator-domain';
import {
  AppError,
  DomainEventRecorder,
  EAppErrorCode,
  Result,
} from '@investflow/shared-domain';
import {
  indexHistoryFixture,
  NOW,
} from '../../index-histories/shared/index-history-fixture';
import {
  indexForecast,
  indexForecastFixture,
} from '../shared/index-forecast-fixture';
import { RequestForecastPublicationChecksCommand } from './request-forecast-publication-checks.command';
import { RequestForecastPublicationChecksUseCase } from './request-forecast-publication-checks.use-case';

function setup(...inUse: readonly IndexForecast[]) {
  const { forecastRepository } = indexForecastFixture(vi.fn, ...inUse);
  const { history, historyRepository, clock } = indexHistoryFixture(vi.fn);
  const events = { record: vi.fn() } as Mocked<DomainEventRecorder>;
  const useCase = new RequestForecastPublicationChecksUseCase(
    historyRepository,
    forecastRepository,
    events,
    clock,
  );
  return {
    forecastRepository,
    events,
    execute: () =>
      useCase.execute(RequestForecastPublicationChecksCommand.of(history.id)),
  };
}

describe('RequestForecastPublicationChecksUseCase', () => {
  it('requests one check per forecast of the index in use, loading none', async () => {
    const [first, second] = [indexForecast('user-1'), indexForecast('user-2')];
    const { forecastRepository, events, execute } = setup(first, second);

    expect((await execute()).value).toBe(2);

    expect(forecastRepository.findIdsInUseByIndex).toHaveBeenCalledWith(
      EEconomicIndex.CDI,
    );
    const recorded = events.record.mock.calls.flat();
    expect(recorded).toEqual([
      expect.any(IndexForecastPublicationCheckRequested),
      expect.any(IndexForecastPublicationCheckRequested),
    ]);
    expect(recorded.map(({ aggregateId }) => aggregateId)).toEqual([
      first.id,
      second.id,
    ]);
    expect(recorded[0].occurredAt).toBe(NOW);
    expect(forecastRepository.findById).not.toHaveBeenCalled();
  });

  it('returns a failed lookup so the queue retries', async () => {
    const failure = new AppError('Falhou.', {
      code: EAppErrorCode.REPOSITORY_FIND_FAILED,
      kind: 'infrastructure',
    });
    const { forecastRepository, events, execute } = setup();
    vi.spyOn(forecastRepository, 'findIdsInUseByIndex').mockResolvedValue(
      Result.err(failure) as never,
    );

    expect((await execute()).error).toBe(failure);
    expect(events.record).not.toHaveBeenCalled();
  });
});
