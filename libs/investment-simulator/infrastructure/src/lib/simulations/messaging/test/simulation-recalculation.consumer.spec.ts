import { AppError, EAppErrorCode, Result } from '@investflow/shared-domain';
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
  const forecast = { execute: vi.fn().mockResolvedValue(result) };
  const publication = { execute: vi.fn().mockResolvedValue(result) };
  const check = { execute: vi.fn().mockResolvedValue(result) };
  const consumer = new SimulationRecalculationConsumer(
    offer as never,
    curve as never,
    forecast as never,
    publication as never,
    check as never,
  );
  return { offer, curve, forecast, publication, check, consumer };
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

  it('recalculates the simulations on the forecast whose values changed', async () => {
    const { forecast, consumer } = setup();

    await consumer.onIndexForecastValuesChanged({
      aggregateId: 'forecast-id',
    });

    expect(forecast.execute).toHaveBeenCalledWith({
      forecastId: 'forecast-id',
    });
  });

  it('requests the checks of the forecasts when values are published', async () => {
    const { curve, publication, consumer } = setup();

    await consumer.onCurvePublishedValuesApplied({ aggregateId: 'curve-id' });

    expect(publication.execute).toHaveBeenCalledWith({ curveId: 'curve-id' });
    expect(curve.execute).not.toHaveBeenCalled();
  });

  it('checks the forecast of a requested check, recalculating nothing yet', async () => {
    const { forecast, check, consumer } = setup();

    await consumer.onIndexForecastPublicationCheckRequested({
      aggregateId: 'forecast-id',
    });

    expect(check.execute).toHaveBeenCalledWith({ forecastId: 'forecast-id' });
    expect(forecast.execute).not.toHaveBeenCalled();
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
