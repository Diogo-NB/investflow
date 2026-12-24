import { EEconomicIndex } from '@investflow/investment-simulator-domain';
import {
  AppError,
  CalendarDate,
  EAppErrorCode,
  Result,
} from '@investflow/shared-domain';
import {
  CdiCurveConsumer,
  IpcaCurveConsumer,
  SelicCurveConsumer,
} from './system-curve.consumer';

vi.mock('@investflow/shared-infrastructure', () => ({
  OnEvent: () => () => undefined,
}));

const payload = {
  aggregateId: 'series-1',
  index: 'SELIC',
  values: [{ referenceDate: '2026-11-03', value: '0.1365' }],
};

type CurveConsumer =
  | typeof CdiCurveConsumer
  | typeof SelicCurveConsumer
  | typeof IpcaCurveConsumer;

function setup(
  Consumer: CurveConsumer,
  result: Result<void, AppError> = Result.ok(undefined),
) {
  const useCase = { execute: vi.fn().mockResolvedValue(result) };
  const applySurvey = { execute: vi.fn().mockResolvedValue(result) };
  return {
    useCase,
    applySurvey,
    consumer: new Consumer(useCase as never, applySurvey as never),
  };
}

describe('SystemCurveConsumer', () => {
  it('applies the published values of its own curve', async () => {
    const { useCase, consumer } = setup(SelicCurveConsumer);

    await consumer.onPublishedIndexValuesImported(payload);

    const command = useCase.execute.mock.calls[0][0];
    expect(command.index).toBe(EEconomicIndex.SELIC);
    expect(command.values[0].referenceDate).toEqual(
      CalendarDate.of('2026-11-03'),
    );
    expect(command.values[0].value.value.toFixed()).toBe('0.1365');
  });

  it.each(['CDI', 'IPCA', 'SELIC_TARGET', 'USD_PTAX_SELL'])(
    'applies nothing for %s, whose values are not of its curve',
    async (index) => {
      const { useCase, consumer } = setup(SelicCurveConsumer);

      await consumer.onPublishedIndexValuesImported({ ...payload, index });

      expect(useCase.execute).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['an unknown index', { ...payload, index: 'IGPM' }],
    ['no values', { index: 'CDI' }],
    [
      'a malformed date',
      { index: 'CDI', values: [{ referenceDate: '03/11/2026', value: '0.1' }] },
    ],
  ])('throws on %s, without applying anything', async (_, invalid) => {
    const { useCase, consumer } = setup(SelicCurveConsumer);

    await expect(
      consumer.onPublishedIndexValuesImported(invalid),
    ).rejects.toThrow();
    expect(useCase.execute).not.toHaveBeenCalled();
  });

  it('throws a failed use case so the queue retries it', async () => {
    const failure = new AppError('Falhou.', {
      code: EAppErrorCode.CURVE_REVISION_CONFLICT,
      kind: 'conflict',
    });
    const { consumer } = setup(SelicCurveConsumer, Result.err(failure));

    await expect(consumer.onPublishedIndexValuesImported(payload)).rejects.toBe(
      failure,
    );
  });

  describe('of a forecast survey', () => {
    const survey = {
      aggregateId: 'survey-1',
      index: 'IPCA',
      surveyDate: '2026-12-18',
      medians: [
        { startDate: '2026-12-01', endDate: '2026-12-31', value: '0.0041' },
      ],
    };

    it('applies the medians in the payload', async () => {
      const { applySurvey, consumer } = setup(IpcaCurveConsumer);

      await consumer.onIndexForecastSurveyImported(survey);

      const command = applySurvey.execute.mock.calls[0][0];
      expect(command.index).toBe(EEconomicIndex.IPCA);
      expect(command.surveyDate).toEqual(CalendarDate.of('2026-12-18'));
      expect(command.medians[0].period.end).toEqual(
        CalendarDate.of('2026-12-31'),
      );
      expect(command.medians[0].value.value.toFixed()).toBe('0.0041');
    });

    it.each([
      [CdiCurveConsumer, EEconomicIndex.CDI],
      [SelicCurveConsumer, EEconomicIndex.SELIC],
    ])('of the target SELIC is applied by %o', async (Consumer, index) => {
      const { applySurvey, consumer } = setup(Consumer);

      await consumer.onIndexForecastSurveyImported({
        ...survey,
        index: 'SELIC_TARGET',
      });

      expect(applySurvey.execute.mock.calls[0][0].index).toBe(index);
    });

    it.each([
      [CdiCurveConsumer, 'IPCA'],
      [SelicCurveConsumer, 'IPCA'],
      [IpcaCurveConsumer, 'SELIC_TARGET'],
    ])('is ignored by %o when it is of the %s', async (Consumer, index) => {
      const { applySurvey, consumer } = setup(Consumer);

      await consumer.onIndexForecastSurveyImported({ ...survey, index });

      expect(applySurvey.execute).not.toHaveBeenCalled();
    });

    it('throws an unapplied one so the queue retries it', async () => {
      const failure = new AppError('Falhou.', {
        code: EAppErrorCode.CURVE_INTERVAL_GAP,
        kind: 'validation',
      });
      const { consumer } = setup(IpcaCurveConsumer, Result.err(failure));

      await expect(consumer.onIndexForecastSurveyImported(survey)).rejects.toBe(
        failure,
      );
    });
  });
});
