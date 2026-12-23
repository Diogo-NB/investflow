import { CalendarDate } from '@investflow/shared-domain';
import { ETitleType } from '../../offers/title-type.enum';
import {
  SimulationPremiseVersions,
  SimulationResult,
} from '../simulation-result.vo';

describe('SimulationResult', () => {
  const premises: SimulationPremiseVersions = {
    simulationRevision: 2,
    offer: { titleType: ETitleType.CDB, termsRevision: 3 },
    curveValuesRevision: 1,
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
      { offer: { titleType: ETitleType.CDB, termsRevision: 4 } },
    ],
    ['the curve values', { curveValuesRevision: 2 }],
    ['the curve', { curveValuesRevision: null }],
    [
      'the methodology of the title type',
      { offer: { titleType: ETitleType.LCA, termsRevision: 3 } },
    ],
    ['a missing offer', { offer: null }],
  ])('has another input fingerprint after %s changed', (_, change) => {
    expect(
      recorded.equals(
        SimulationResult.inputFingerprintFor({ ...premises, ...change }),
      ),
    ).toBe(false);
  });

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
        offer: { titleType, termsRevision: 3 },
        investmentDate: CalendarDate.of(day),
      });
      expect(fingerprint.toString()).toContain(`methodology:"${version}"`);
    },
  );
});
