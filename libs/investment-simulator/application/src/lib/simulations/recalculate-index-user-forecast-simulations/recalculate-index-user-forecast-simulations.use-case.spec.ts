import type { Mocked } from 'vitest';
import {
  EEconomicIndex,
  SimulationCalculationRequested,
} from '@investflow/investment-simulator-domain';
import { Clock } from '@investflow/shared-application';
import {
  AppError,
  CalendarDate,
  DomainEventRecorder,
  EAppErrorCode,
  Result,
  UtcInstant,
} from '@investflow/shared-domain';
import { CurveRepository } from '../../curves/curve.repository';
import { cdiCurve } from '../shared/simulation-fixture';
import { SimulationRepository } from '../simulation.repository';
import { RecalculateIndexUserForecastSimulationsCommand } from './recalculate-index-user-forecast-simulations.command';
import { RecalculateIndexUserForecastSimulationsUseCase } from './recalculate-index-user-forecast-simulations.use-case';

const NOW = UtcInstant.ofIso('2026-12-24T12:00:00Z');

function setup(ids: Result<string[], AppError>) {
  const simulations = {
    findIdsByUserForecastIndex: vi.fn().mockResolvedValue(ids),
  } as unknown as Mocked<SimulationRepository>;
  const events = { record: vi.fn() } as Mocked<DomainEventRecorder>;
  const useCase = new RecalculateIndexUserForecastSimulationsUseCase(
    {
      findById: async () => Result.ok(cdiCurve()),
    } as unknown as CurveRepository,
    simulations,
    events,
    { now: () => NOW } as unknown as Clock,
  );
  const execute = () =>
    useCase.execute(
      RecalculateIndexUserForecastSimulationsCommand.fromRequest({
        curveId: 'curve-id',
        previousPublishedThrough: '2026-12-22',
      }),
    );
  return { simulations, events, execute };
}

describe('RecalculateIndexUserForecastSimulationsUseCase', () => {
  it('requests the simulations on forecasts of the index that matured after the values it had', async () => {
    const { simulations, events, execute } = setup(Result.ok(['a', 'b']));

    expect((await execute()).value).toBe(2);

    expect(simulations.findIdsByUserForecastIndex).toHaveBeenCalledWith(
      EEconomicIndex.CDI,
      CalendarDate.of('2026-12-22'),
    );
    const requested = events.record.mock.calls[0];
    expect(requested).toEqual([
      expect.any(SimulationCalculationRequested),
      expect.any(SimulationCalculationRequested),
    ]);
    expect(requested.map((event) => event.aggregateId)).toEqual(['a', 'b']);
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
