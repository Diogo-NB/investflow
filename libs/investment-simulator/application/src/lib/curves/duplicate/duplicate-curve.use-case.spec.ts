import {
  EEconomicIndex,
  ForecastStep,
  IndexForecast,
  IndexValue,
} from '@investflow/investment-simulator-domain';
import { CalendarDate, EAppErrorCode } from '@investflow/shared-domain';
import {
  indexForecastFixture,
  marketForecast,
} from '../../index-forecasts/shared/index-forecast-fixture';
import { curveFixture, OTHER_USER, USER } from '../shared/curve-fixture';
import { DuplicateCurveCommand } from './duplicate-curve.command';
import { DuplicateCurveUseCase } from './duplicate-curve.use-case';

function setup(market = marketForecast()) {
  const fixture = curveFixture(vi.fn);
  const useCase = new DuplicateCurveUseCase(
    fixture.curveRepository,
    indexForecastFixture(vi.fn, market).forecastRepository,
    fixture.clock,
  );
  return { ...fixture, useCase };
}

describe('DuplicateCurveUseCase', () => {
  it.each([null, USER])(
    "copies a curve owned by %s into the user's private copy",
    async (owner) => {
      const { useCase, given, curves } = setup();
      const source = given(owner);

      const result = await useCase.execute(
        DuplicateCurveCommand.fromRequest(USER, { curveId: source.id }),
      );

      const copy = curves.get(result.value.curveId);
      expect(copy?.id).not.toBe(source.id);
      expect(copy?.ownerId).toBe(USER);
      expect(copy?.name).toBe('CDI (cópia)');
      expect(copy?.intervals).toEqual(source.intervals);
    },
  );

  it('goes on with what the market expects, until the last date surveyed', async () => {
    const { useCase, given, curves } = setup(
      IndexForecast.reconstitute({
        id: 'market-cdi',
        ownerId: null,
        index: EEconomicIndex.CDI,
        name: 'Do mercado',
        steps: [
          ForecastStep.of(CalendarDate.of('2026-12-10'), IndexValue.of('0.11')),
        ],
        survey: {
          date: CalendarDate.of('2026-10-09'),
          endDate: CalendarDate.of('2027-12-31'),
        },
        revision: 2,
        valuesRevision: 2,
        valuesRevisionPublishedThrough: null,
        deletedAt: null,
      }),
    );
    const source = given(null);

    const result = await useCase.execute(
      DuplicateCurveCommand.fromRequest(USER, { curveId: source.id }),
    );

    const copy = curves.get(result.value.curveId);
    expect(
      copy?.intervals.map(({ range, value }) => [
        range.start.toIsoString(),
        range.end.toIsoString(),
        value.value.toFixed(),
      ]),
    ).toEqual([
      ['2026-10-01', '2026-10-31', '0.12'],
      ['2026-11-01', '2026-12-09', '0.12'],
      ['2026-12-10', '2027-12-31', '0.11'],
    ]);
  });

  it("treats another user's curve as missing", async () => {
    const { useCase, given, curveRepository } = setup();
    const source = given(OTHER_USER);

    const result = await useCase.execute(
      DuplicateCurveCommand.fromRequest(USER, { curveId: source.id }),
    );

    expect(result.error.code).toBe(EAppErrorCode.CURVE_NOT_FOUND);
    expect(curveRepository.save).not.toHaveBeenCalled();
  });
});
