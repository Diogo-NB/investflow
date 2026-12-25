import {
  Curve,
  CurveInterval,
  EEconomicIndex,
  IndexValue,
} from '@investflow/investment-simulator-domain';
import { Clock } from '@investflow/shared-application';
import {
  AppError,
  CalendarDate,
  CalendarDateRange,
  EAppErrorCode,
  Result,
  UtcInstant,
} from '@investflow/shared-domain';
import { CurveRepository } from '../curve.repository';
import { ApplyPublishedIndexValuesCommand } from './apply-published-index-values.command';
import { ApplyPublishedIndexValuesUseCase } from './apply-published-index-values.use-case';

const curve = () =>
  Curve.reconstitute({
    id: 'curve-1',
    index: EEconomicIndex.SELIC,
    revision: 1,
    intervals: [
      CurveInterval.create(
        CalendarDateRange.of(
          CalendarDate.of('2026-09-17'),
          CalendarDate.of('2026-10-30'),
        ),
        IndexValue.of('0.1365'),
      ),
    ],
  });

function setup(found: Result<Curve, AppError>) {
  const findByIndex = vi.fn().mockResolvedValue(found);
  const save = vi.fn().mockResolvedValue(Result.ok(undefined));
  const clock: Clock = {
    now: () => UtcInstant.ofIso('2026-11-04T13:00:00.000Z'),
    today: () => CalendarDate.of('2026-11-04'),
  };
  const useCase = new ApplyPublishedIndexValuesUseCase(
    { findByIndex, save } as unknown as CurveRepository,
    clock,
  );
  return { useCase, findByIndex, save };
}

const command = ApplyPublishedIndexValuesCommand.fromRequest({
  index: 'SELIC',
  values: [{ referenceDate: '2026-11-03', value: '0.1365' }],
});

describe('ApplyPublishedIndexValuesUseCase', () => {
  it('applies the values to the ones of their index and saves', async () => {
    const found = curve();
    const { useCase, findByIndex, save } = setup(Result.ok(found));

    const result = await useCase.execute(command);

    expect(result.isOk()).toBe(true);
    expect(findByIndex).toHaveBeenCalledWith(EEconomicIndex.SELIC);
    expect(found.lastInterval.range.end.toIsoString()).toBe('2026-11-03');
    expect(save).toHaveBeenCalledWith(found);
  });

  it('returns a failed read and saves nothing', async () => {
    const failure = new AppError('Falhou.', {
      code: EAppErrorCode.REPOSITORY_FIND_FAILED,
      kind: 'infrastructure',
    });
    const { useCase, save } = setup(Result.err(failure));

    const result = await useCase.execute(command);

    expect(result.error).toBe(failure);
    expect(save).not.toHaveBeenCalled();
  });
});
