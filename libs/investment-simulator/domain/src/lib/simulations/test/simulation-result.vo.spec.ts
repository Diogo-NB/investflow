import { CalendarDate } from '@investflow/shared-domain';
import { EEconomicIndex } from '../../curves/economic-index.enum';
import { ETitleType } from '../../offers/title-type.enum';
import {
  SimulationPremiseVersions,
  SimulationResult,
} from '../simulation-result.vo';

describe('SimulationResult', () => {
  const premises: SimulationPremiseVersions = {
    simulationRevision: 2,
    offer: {
      titleType: ETitleType.CDB,
      termsRevision: 3,
      maturityDate: CalendarDate.of('2030-01-02'),
    },
    indexValues: { kind: 'CURVE', valuesRevision: 1 },
    investmentDate: CalendarDate.of('2026-01-02'),
  };
  const recorded = SimulationResult.inputFingerprintFor(premises);

  it('has the same input fingerprint for the same premises', () => {
    expect(
      recorded.equals(SimulationResult.inputFingerprintFor({ ...premises })),
    ).toBe(true);
  });

  it.each<[string, Partial<SimulationPremiseVersions>]>([
    ['the simulation', { simulationRevision: 3 }],
    [
      'the offer terms',
      {
        offer: {
          titleType: ETitleType.CDB,
          termsRevision: 4,
          maturityDate: CalendarDate.of('2030-01-02'),
        },
      },
    ],
    ['the curve values', { indexValues: { kind: 'CURVE', valuesRevision: 2 } }],
    ['the curve', { indexValues: null }],
    [
      'the methodology of the title type',
      {
        offer: {
          titleType: ETitleType.LCA,
          termsRevision: 3,
          maturityDate: CalendarDate.of('2030-01-02'),
        },
      },
    ],
    ['a missing offer', { offer: null }],
  ])('has another input fingerprint after %s changed', (_, change) => {
    expect(
      recorded.equals(
        SimulationResult.inputFingerprintFor({ ...premises, ...change }),
      ),
    ).toBe(false);
  });

  const onForecast = (
    index: EEconomicIndex,
    maturityDate: string,
    publishedThrough: string,
  ) =>
    SimulationResult.inputFingerprintFor({
      ...premises,
      offer: {
        titleType: ETitleType.CDB,
        termsRevision: 3,
        maturityDate: CalendarDate.of(maturityDate),
      },
      indexValues: {
        kind: 'USER_FORECAST',
        valuesRevision: 5,
        index,
        publishedThrough: CalendarDate.of(publishedThrough),
      },
    }).toString();

  // Stored results compare against these texts, so changing one makes every
  // result outdated.
  it('keeps the text of the fingerprint', () => {
    expect(recorded.toString()).toBe(
      'v1|simulation:2|offerTerms:3|curveValues:1|methodology:"cdb-252-v1"',
    );
    expect(
      SimulationResult.inputFingerprintFor({
        ...premises,
        indexValues: null,
      }).toString(),
    ).toBe(
      'v1|simulation:2|offerTerms:3|curveValues:null|methodology:"cdb-252-v1"',
    );
    expect(onForecast(EEconomicIndex.CDI, '2030-01-02', '2026-12-23')).toBe(
      'v1|simulation:2|offerTerms:3|userForecastValues:5|publishedThrough:"2026-12-23"|methodology:"cdb-252-v1"',
    );
  });

  it.each([
    // The last business day before a Monday is the Friday.
    [EEconomicIndex.CDI, '2026-12-21', '2026-12-18'],
    // The variation of the month before, and of two months before.
    [EEconomicIndex.IPCA, '2026-12-15', '2026-11-30'],
    [EEconomicIndex.IPCA, '2026-12-10', '2026-10-31'],
  ])(
    'on a forecast, ignores the %s published after the last value a title maturing on %s reads',
    (index, maturityDate, lastDateRead) => {
      const published = onForecast(index, maturityDate, lastDateRead);

      expect(published).toContain(`publishedThrough:"${lastDateRead}"`);
      expect(onForecast(index, maturityDate, '2027-06-30')).toBe(published);
    },
  );

  // Results calculated before the 2027 rule stay current only where their
  // numbers did not change.
  it.each([
    [ETitleType.LCI, '2026-12-31', 'lci-252-v1'],
    [ETitleType.LCI, '2027-01-01', 'lci-252-v2'],
    [ETitleType.LCA, '2026-12-31', 'lca-252-v1'],
    [ETitleType.LCA, '2027-01-01', 'lca-252-v2'],
    [ETitleType.CDB, '2027-01-01', 'cdb-252-v1'],
  ])(
    'records for %s invested on %s the methodology %s',
    (titleType, day, version) => {
      const fingerprint = SimulationResult.inputFingerprintFor({
        ...premises,
        offer: {
          titleType,
          termsRevision: 3,
          maturityDate: CalendarDate.of('2030-01-02'),
        },
        investmentDate: CalendarDate.of(day),
      });
      expect(fingerprint.toString()).toContain(`methodology:"${version}"`);
    },
  );
});
