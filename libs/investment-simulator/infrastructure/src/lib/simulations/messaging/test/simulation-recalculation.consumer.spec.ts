import {
  AppError,
  CalendarDate,
  EAppErrorCode,
  Result,
} from '@investflow/shared-domain';
import { SimulationRecalculationConsumer } from '../simulation-recalculation.consumer';

vi.mock('@investflow/shared-infrastructure', () => ({
  OnEvent: () => () => undefined,
}));

const FAILURE = new AppError('Falhou.', {
  code: EAppErrorCode.REPOSITORY_FIND_FAILED,
  kind: 'infrastructure',
});

function setup(result: Result<void, AppError> = Result.ok(undefined)) {
  const offer = { execute: vi.fn().mockResolvedValue(result) };
  const curve = { execute: vi.fn().mockResolvedValue(result) };
  const userForecast = { execute: vi.fn().mockResolvedValue(result) };
  const indexUserForecasts = { execute: vi.fn().mockResolvedValue(result) };
  const consumer = new SimulationRecalculationConsumer(
    offer as never,
    curve as never,
    userForecast as never,
    indexUserForecasts as never,
  );
  return { offer, curve, userForecast, indexUserForecasts, consumer };
}

describe('SimulationRecalculationConsumer', () => {
  it.each(['onOfferTermsChanged', 'onOfferDeleted'] as const)(
    'recalculates the simulations of the offer on %s',
    async (handler) => {
      const { offer, curve, consumer } = setup();

      await consumer[handler]({ aggregateId: 'offer-id' });

      expect(offer.execute).toHaveBeenCalledWith({ offerId: 'offer-id' });
      expect(curve.execute).not.toHaveBeenCalled();
    },
  );

  it.each(['onCurveValuesChanged', 'onCurveDeleted'] as const)(
    'recalculates the simulations of the curve on %s',
    async (handler) => {
      const { offer, curve, consumer } = setup();

      await consumer[handler]({ aggregateId: 'curve-id' });

      expect(curve.execute).toHaveBeenCalledWith({ curveId: 'curve-id' });
      expect(offer.execute).not.toHaveBeenCalled();
    },
  );

  it('recalculates the simulations on the forecast whose steps changed', async () => {
    const { userForecast, consumer } = setup();

    await consumer.onUserIndexForecastStepsChanged({
      aggregateId: 'forecast-id',
    });

    expect(userForecast.execute).toHaveBeenCalledWith({
      userForecastId: 'forecast-id',
    });
  });

  it('recalculates only the simulations on forecasts when values are published', async () => {
    const { curve, indexUserForecasts, consumer } = setup();

    await consumer.onCurvePublishedValuesApplied({
      aggregateId: 'curve-id',
      previousPublishedThrough: '2026-12-22',
    });

    expect(indexUserForecasts.execute).toHaveBeenCalledWith({
      curveId: 'curve-id',
      previousPublishedThrough: CalendarDate.of('2026-12-22'),
    });
    expect(curve.execute).not.toHaveBeenCalled();
  });

  it('throws on published values without the date the curve had', async () => {
    const { indexUserForecasts, consumer } = setup();

    await expect(
      consumer.onCurvePublishedValuesApplied({ aggregateId: 'curve-id' }),
    ).rejects.toThrow();
    expect(indexUserForecasts.execute).not.toHaveBeenCalled();
  });

  it('throws a failure so the queue retries the message', async () => {
    const { consumer } = setup(Result.err(FAILURE));

    await expect(
      consumer.onCurveValuesChanged({ aggregateId: 'curve-id' }),
    ).rejects.toBe(FAILURE);
  });

  it('throws on a payload without the premise', async () => {
    const { offer, consumer } = setup();

    await expect(
      consumer.onOfferDeleted({ eventType: 'OfferDeleted' }),
    ).rejects.toThrow();
    expect(offer.execute).not.toHaveBeenCalled();
  });
});
