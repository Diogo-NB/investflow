import { CalendarDate } from '@investflow/shared-domain';
import { EEconomicIndex } from '../../curves/economic-index.enum';
import { MonthlyIndexation } from '../../offers/terms/indexation/indexation.vo';
import {
  fixedRate,
  indexPlus,
} from '../../offers/terms/remuneration/test/remuneration-fixture';
import {
  SimulationAssumptions,
  SimulationAssumptionsProps,
} from '../simulation-assumptions.vo';

const { CDI, IPCA } = EEconomicIndex;

const assumptionsOf = (
  remuneration: SimulationAssumptionsProps['remuneration'],
  maturityDate: string,
  curve: { index: EEconomicIndex; lastDeclaredDate: string } | null,
) =>
  SimulationAssumptions.of({
    remuneration,
    maturityDate: CalendarDate.of(maturityDate),
    curve: curve && {
      index: curve.index,
      lastDeclaredDate: CalendarDate.of(curve.lastDeclaredDate),
      forecast: null,
    },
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
});
