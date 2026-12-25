import { IndexForecast } from '@investflow/investment-simulator-domain';
import { EAppErrorCode } from '@investflow/shared-domain';
import { curveFixture } from '../../curves/shared/curve-fixture';
import {
  indexForecast,
  indexForecastFixture,
  marketForecast,
} from '../shared/index-forecast-fixture';
import { BuildIndexForecastValuesUsedQuery } from './build-index-forecast-values-used.query';
import { BuildIndexForecastValuesUsedUseCase } from './build-index-forecast-values-used.use-case';

function setup(forecast: IndexForecast) {
  const { forecastRepository } = indexForecastFixture(vi.fn, forecast);
  const { curveRepository, given } = curveFixture(vi.fn);
  // The CDI published at 12% through 31 October 2026.
  given(null);
  const useCase = new BuildIndexForecastValuesUsedUseCase(
    forecastRepository,
    curveRepository,
  );
  return {
    curveRepository,
    execute: (viewerId: string, forecastId = forecast.id) =>
      useCase.execute(
        BuildIndexForecastValuesUsedQuery.of(viewerId, forecastId),
      ),
  };
}

describe('BuildIndexForecastValuesUsedUseCase', () => {
  it("continues the published values of the index with the forecast's", async () => {
    const forecast = indexForecast('user-1');

    const built = (await setup(forecast).execute('user-1')).value;

    expect(built.forecast).toBe(forecast);
    const { published, repeated, expected } = built.valuesUsed;
    const describeValue = ({ range, value }: (typeof expected)[number]) => [
      range.start.toIsoString(),
      value.value.toFixed(),
    ];
    expect(published.map(describeValue)).toEqual([['2026-10-01', '0.12']]);
    expect(repeated && describeValue(repeated)).toEqual(['2026-11-01', '0.12']);
    expect(expected.map(describeValue)).toEqual([['2027-07-01', '0.09']]);
  });

  it("shows the market's to every user, repeating the last published value before its first survey", async () => {
    const market = marketForecast();

    const { valuesUsed } = (await setup(market).execute('user-2')).value;

    expect(valuesUsed.expected).toEqual([]);
    expect(valuesUsed.lastValue.value.toFixed()).toBe('0.12');
  });

  it("reports another user's and an unknown forecast as missing", async () => {
    const { curveRepository, execute } = setup(indexForecast('user-1'));

    expect((await execute('user-2')).error.code).toBe(
      EAppErrorCode.INDEX_FORECAST_NOT_FOUND,
    );
    expect((await execute('user-1', 'unknown')).error.code).toBe(
      EAppErrorCode.INDEX_FORECAST_NOT_FOUND,
    );
    expect(curveRepository.findSystemCurve).not.toHaveBeenCalled();
  });
});
