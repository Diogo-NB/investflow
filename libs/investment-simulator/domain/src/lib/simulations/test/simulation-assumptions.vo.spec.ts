import { CalendarDate } from '@investflow/shared-domain';
import { EEconomicIndex } from '../../curves/economic-index.enum';
import { ETitleType } from '../../offers/title-type.enum';
import { MonthlyIndexation } from '../../offers/terms/indexation/indexation.vo';
import {
  fixedRate,
  indexPlus,
} from '../../offers/terms/remuneration/test/remuneration-fixture';
import {
  SimulationAssumptions,
  SimulationAssumptionsProps,
} from '../simulation-assumptions.vo';

const { CDI, IPCA, SELIC } = EEconomicIndex;

const assumptionsOf = (
  remuneration: SimulationAssumptionsProps['remuneration'],
  maturityDate: string,
  curve: { index: EEconomicIndex; lastDeclaredDate: string } | null,
  titleType = ETitleType.CDB,
  userForecast: SimulationAssumptionsProps['userForecast'] = null,
) =>
  SimulationAssumptions.of({
    titleType,
    remuneration,
    maturityDate: CalendarDate.of(maturityDate),
    curve: curve && {
      index: curve.index,
      lastDeclaredDate: CalendarDate.of(curve.lastDeclaredDate),
      forecast: null,
    },
    userForecast,
  });

describe('SimulationAssumptions', () => {
  it('takes nothing for granted with a fixed rate', () => {
    const { indexation, assumedValues } = assumptionsOf(
      fixedRate(),
      '2026-10-19',
      null,
    );
    expect(indexation).toBeNull();
    expect(assumedValues).toBeNull();
  });

  it('assumes the custody fee of the title and its remuneration', () => {
    const feeOf = (
      titleType: ETitleType,
      remuneration: SimulationAssumptionsProps['remuneration'],
    ) => assumptionsOf(remuneration, '2029-03-01', null, titleType).custodyFee;

    expect(feeOf(ETitleType.CDB, indexPlus(SELIC))).toBeNull();
    expect(
      feeOf(
        ETitleType.TREASURY_BOND,
        indexPlus(SELIC),
      )?.exemptBalance.amount.toFixed(),
    ).toBe('10000');
    expect(
      feeOf(ETitleType.TREASURY_BOND, fixedRate())?.exemptBalance.isZero,
    ).toBe(true);
  });

  it('assumes values only for the dates its contract reads', () => {
    // An anniversary on the 10th applies the IPCA of two months before.
    const declared = { index: IPCA, lastDeclaredDate: '2026-11-30' };
    const early = assumptionsOf(indexPlus(IPCA), '2027-01-10', declared);
    const late = assumptionsOf(indexPlus(IPCA), '2027-01-15', declared);

    expect(early.indexation).toBeInstanceOf(MonthlyIndexation);
    expect(early.assumedValues?.heldFrom).toBeNull();
    expect(late.assumedValues?.heldFrom?.toIsoString()).toBe('2026-12-01');
  });

  it('describes a curve of another index by what a title of its own would read', () => {
    const { indexation, assumedValues } = assumptionsOf(
      indexPlus(IPCA),
      '2027-01-11',
      {
        index: CDI,
        lastDeclaredDate: '2026-12-31',
      },
    );

    expect(indexation?.index).toBe(IPCA);
    expect(assumedValues?.heldFrom?.toIsoString()).toBe('2027-01-01');
  });

  it('rests on the forecast of the user from the first date not published', () => {
    const usedFrom = (
      index: EEconomicIndex,
      maturityDate: string,
      publishedThrough: string,
    ) =>
      assumptionsOf(indexPlus(index), maturityDate, null, ETitleType.CDB, {
        index,
        publishedThrough: CalendarDate.of(publishedThrough),
      }).userForecastUsedFrom?.toIsoString() ?? null;

    expect(usedFrom(CDI, '2027-01-15', '2026-12-23')).toBe('2026-12-24');
    // The last business day before maturity is already published.
    expect(usedFrom(CDI, '2026-12-24', '2026-12-23')).toBeNull();
    // An anniversary on the 10th applies the IPCA of two months before.
    expect(usedFrom(IPCA, '2027-01-10', '2026-11-30')).toBeNull();
    expect(usedFrom(IPCA, '2027-01-15', '2026-11-30')).toBe('2026-12-01');
  });
});
