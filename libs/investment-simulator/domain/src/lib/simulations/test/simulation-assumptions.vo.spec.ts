import { CalendarDate } from '@investflow/shared-domain';
import { EEconomicIndex } from '../../index-histories/economic-index.enum';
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

const assumptionsOf = ({
  remuneration,
  maturityDate,
  published = null,
  titleType = ETitleType.CDB,
}: {
  remuneration: SimulationAssumptionsProps['remuneration'];
  maturityDate: string;
  published?: { index: EEconomicIndex; lastPublishedDate: string } | null;
  titleType?: ETitleType;
}) =>
  SimulationAssumptions.of({
    titleType,
    remuneration,
    maturityDate: CalendarDate.of(maturityDate),
    indexValues: published && {
      index: published.index,
      lastPublishedDate: CalendarDate.of(published.lastPublishedDate),
      forecast: { ownerId: 'user-1', surveyEndDate: null },
    },
  });

describe('SimulationAssumptions', () => {
  it('takes nothing for granted with a fixed rate', () => {
    const { indexation, assumedValues } = assumptionsOf({
      remuneration: fixedRate(),
      maturityDate: '2026-10-19',
    });
    expect(indexation).toBeNull();
    expect(assumedValues).toBeNull();
  });

  it('assumes the custody fee of the title and its remuneration', () => {
    const feeOf = (
      titleType: ETitleType,
      remuneration: SimulationAssumptionsProps['remuneration'],
    ) =>
      assumptionsOf({ remuneration, maturityDate: '2029-03-01', titleType })
        .custodyFee;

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
    const published = { index: IPCA, lastPublishedDate: '2026-11-30' };
    const early = assumptionsOf({
      remuneration: indexPlus(IPCA),
      maturityDate: '2027-01-10',
      published,
    });
    const late = assumptionsOf({
      remuneration: indexPlus(IPCA),
      maturityDate: '2027-01-15',
      published,
    });

    expect(early.indexation).toBeInstanceOf(MonthlyIndexation);
    expect(early.assumedValues?.usedFrom).toBeNull();
    expect(late.assumedValues?.usedFrom?.toIsoString()).toBe('2026-12-01');
  });

  it('describes a forecast of another index by what a title of its own would read', () => {
    const { indexation, assumedValues } = assumptionsOf({
      remuneration: indexPlus(IPCA),
      maturityDate: '2027-01-11',
      published: {
        index: CDI,
        lastPublishedDate: '2026-12-31',
      },
    });

    expect(indexation?.index).toBe(IPCA);
    expect(assumedValues?.usedFrom?.toIsoString()).toBe('2027-01-01');
  });
});
