import type { Mocked } from 'vitest';
import { SimulationCalculationRequested } from '@investflow/investment-simulator-domain';
import { Clock } from '@investflow/shared-application';
import {
  AppError,
  DomainEventRecorder,
  EAppErrorCode,
  Result,
  UtcInstant,
} from '@investflow/shared-domain';
import { SimulationRepository } from '../simulation.repository';
import { RecalculateUserForecastSimulationsCommand } from './recalculate-user-forecast-simulations.command';
import { RecalculateUserForecastSimulationsUseCase } from './recalculate-user-forecast-simulations.use-case';

const NOW = UtcInstant.ofIso('2026-10-10T12:00:00Z');

function setup(ids: Result<string[], AppError>) {
  const simulations = {
    findIdsByUserForecast: vi.fn().mockResolvedValue(ids),
  } as unknown as Mocked<SimulationRepository>;
  const events = { record: vi.fn() } as Mocked<DomainEventRecorder>;
  const useCase = new RecalculateUserForecastSimulationsUseCase(
    simulations,
    events,
    {
      now: () => NOW,
    } as unknown as Clock,
  );
  const execute = () =>
    useCase.execute(
      RecalculateUserForecastSimulationsCommand.of('forecast-id'),
    );
  return { simulations, events, execute };
}

describe('RecalculateUserForecastSimulationsUseCase', () => {
  it('requests one calculation per simulation on the forecast', async () => {
    const { simulations, events, execute } = setup(Result.ok(['a', 'b']));

    expect((await execute()).value).toBe(2);

    expect(simulations.findIdsByUserForecast).toHaveBeenCalledWith(
      'forecast-id',
    );
    expect(events.record).toHaveBeenCalledTimes(1);
    const requested = events.record.mock.calls[0];
    expect(requested).toEqual([
      expect.any(SimulationCalculationRequested),
      expect.any(SimulationCalculationRequested),
    ]);
    expect(requested.map((event) => event.aggregateId)).toEqual(['a', 'b']);
    expect(requested[0].occurredAt).toBe(NOW);
  });

  it('requests nothing when no simulation is on the forecast', async () => {
    const { events, execute } = setup(Result.ok([]));

    expect((await execute()).value).toBe(0);
    expect(events.record).toHaveBeenCalledWith();
  });

  it('returns a failed lookup so the queue retries', async () => {
    const failure = new AppError('Falhou.', {
      code: EAppErrorCode.REPOSITORY_FIND_FAILED,
      kind: 'infrastructure',
    });
    const { events, execute } = setup(Result.err(failure));

    expect((await execute()).error).toBe(failure);
    expect(events.record).not.toHaveBeenCalled();
  });
});
