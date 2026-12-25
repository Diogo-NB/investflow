import { EEconomicIndex } from '@investflow/investment-simulator-domain';
import {
  AppError,
  CalendarDate,
  EAppErrorCode,
  Result,
} from '@investflow/shared-domain';
import { PublishedIndexValuesConsumer } from './published-index-values.consumer';

vi.mock('@investflow/shared-infrastructure', () => ({
  OnEvent: () => () => undefined,
}));

const payload = {
  aggregateId: 'series-1',
  index: 'SELIC',
  values: [{ referenceDate: '2026-11-03', value: '0.1365' }],
};

function setup(result: Result<void, AppError> = Result.ok(undefined)) {
  const useCase = { execute: vi.fn().mockResolvedValue(result) };
  const applySurvey = { execute: vi.fn().mockResolvedValue(result) };
  return {
    useCase,
    applySurvey,
    consumer: new PublishedIndexValuesConsumer(
      useCase as never,
      applySurvey as never,
    ),
  };
}

describe('PublishedIndexValuesConsumer', () => {
  it('applies the values in the payload', async () => {
    const { useCase, consumer } = setup();

    await consumer.onPublishedIndexValuesImported(payload);

    const command = useCase.execute.mock.calls[0][0];
    expect(command.index).toBe(EEconomicIndex.SELIC);
    expect(command.values[0].referenceDate).toEqual(
      CalendarDate.of('2026-11-03'),
    );
    expect(command.values[0].value.value.toFixed()).toBe('0.1365');
  });

  it.each(['SELIC_TARGET', 'USD_PTAX_SELL'])(
    'applies nothing for %s, which feeds no history',
    async (index) => {
      const { useCase, consumer } = setup();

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
    const { useCase, consumer } = setup();

    await expect(
      consumer.onPublishedIndexValuesImported(invalid),
    ).rejects.toThrow();
    expect(useCase.execute).not.toHaveBeenCalled();
  });

  it('throws a failed use case so the queue retries it', async () => {
    const failure = new AppError('Falhou.', {
      code: EAppErrorCode.INDEX_HISTORY_REVISION_CONFLICT,
      kind: 'conflict',
    });
    const { consumer } = setup(Result.err(failure));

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
      const { applySurvey, consumer } = setup();

      await consumer.onIndexForecastSurveyImported(survey);

      const command = applySurvey.execute.mock.calls[0][0];
      expect(command.index).toBe(EEconomicIndex.IPCA);
      expect(command.surveyDate).toEqual(CalendarDate.of('2026-12-18'));
      expect(command.medians[0].period.end).toEqual(
        CalendarDate.of('2026-12-31'),
      );
      expect(command.medians[0].value.value.toFixed()).toBe('0.0041');
    });

    it('of the target SELIC is applied only to the forecast of the SELIC', async () => {
      const { applySurvey, consumer } = setup();

      await consumer.onIndexForecastSurveyImported({
        ...survey,
        index: 'SELIC_TARGET',
      });

      expect(applySurvey.execute).toHaveBeenCalledTimes(1);
      expect(applySurvey.execute.mock.calls[0][0].index).toBe(
        EEconomicIndex.SELIC,
      );
    });

    it('is applied to the forecast of the CDI once that of the SELIC took it', async () => {
      const { applySurvey, consumer } = setup();

      await consumer.onIndexForecastSurveyApplied({
        ...survey,
        index: 'SELIC',
      });

      expect(applySurvey.execute).toHaveBeenCalledTimes(1);
      const command = applySurvey.execute.mock.calls[0][0];
      expect(command.index).toBe(EEconomicIndex.CDI);
      expect(command.surveyDate).toEqual(CalendarDate.of('2026-12-18'));
      expect(command.medians[0].value.value.toFixed()).toBe('0.0041');
    });

    it.each(['CDI', 'IPCA'])(
      'is applied to no other forecast once that of the %s took it',
      async (index) => {
        const { applySurvey, consumer } = setup();

        await consumer.onIndexForecastSurveyApplied({ ...survey, index });

        expect(applySurvey.execute).not.toHaveBeenCalled();
      },
    );

    it('throws when the forecast of the CDI could not take it, so the queue retries it', async () => {
      const failure = new AppError('Falhou.', {
        code: EAppErrorCode.INDEX_FORECAST_REVISION_CONFLICT,
        kind: 'conflict',
      });
      const { consumer } = setup(Result.err(failure));

      await expect(
        consumer.onIndexForecastSurveyApplied({ ...survey, index: 'SELIC' }),
      ).rejects.toBe(failure);
    });

    it('throws an unapplied one so the queue retries it', async () => {
      const failure = new AppError('Falhou.', {
        code: EAppErrorCode.INVALID_INDEX_FORECAST,
        kind: 'validation',
      });
      const { consumer } = setup(Result.err(failure));

      await expect(consumer.onIndexForecastSurveyImported(survey)).rejects.toBe(
        failure,
      );
    });
  });
});
