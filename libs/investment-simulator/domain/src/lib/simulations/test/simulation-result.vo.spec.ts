import { CalendarDate } from '@investflow/shared-domain';
import { ETitleType } from '../../offers/title-type.enum';
import {
  FoundPremises,
  SimulationReferences,
  SimulationResult,
} from '../simulation-result.vo';

describe('SimulationResult', () => {
  const CDB = { titleType: ETitleType.CDB, termsRevision: 3 };
  const forecast = { valuesRevision: 4 };
  const simulation: SimulationReferences = {
    revision: 2,
    investmentDate: CalendarDate.of('2026-01-02'),
    forecastId: 'forecast',
  };
  const found: FoundPremises = { offer: CDB, forecast };
  const recorded = SimulationResult.inputFingerprintFor(simulation, found);

  it('has the same input fingerprint for the same premises', () => {
    expect(
      recorded.equals(
        SimulationResult.inputFingerprintFor({ ...simulation }, { ...found }),
      ),
    ).toBe(true);
  });

  it.each<[string, Partial<SimulationReferences>, Partial<FoundPremises>]>([
    ['the simulation', { revision: 3 }, {}],
    ['the offer terms', {}, { offer: { ...CDB, termsRevision: 4 } }],
    [
      'the values read on its forecast',
      {},
      { forecast: { valuesRevision: 5 } },
    ],
    [
      'the methodology of the title type',
      {},
      { offer: { ...CDB, titleType: ETitleType.LCA } },
    ],
  ])('has another input fingerprint after %s changed', (_, change, now) => {
    expect(
      recorded.equals(
        SimulationResult.inputFingerprintFor(
          { ...simulation, ...change },
          { ...found, ...now },
        ),
      ),
    ).toBe(false);
  });

  it.each<[string, FoundPremises]>([
    ['the offer', { ...found, offer: null }],
    ['the forecast', { ...found, forecast: null }],
  ])('counts no premise without %s', (_, premises) => {
    expect(
      SimulationResult.inputFingerprintFor(simulation, premises).toString(),
    ).toBe(
      'v1|simulation:2|offerTerms:null|forecastValues:null|methodology:null',
    );
  });

  // Stored results compare against these texts, so changing one makes every
  // result outdated.
  it('keeps the text of the fingerprint', () => {
    expect(recorded.toString()).toBe(
      'v1|simulation:2|offerTerms:3|forecastValues:4|methodology:"cdb-252-v1"',
    );
    expect(
      SimulationResult.inputFingerprintFor(
        { ...simulation, forecastId: null },
        { ...found, forecast: null },
      ).toString(),
    ).toBe(
      'v1|simulation:2|offerTerms:3|forecastValues:null|methodology:"cdb-252-v1"',
    );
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
      const fingerprint = SimulationResult.inputFingerprintFor(
        { ...simulation, investmentDate: CalendarDate.of(day) },
        { ...found, offer: { ...CDB, titleType } },
      );
      expect(fingerprint.toString()).toContain(`methodology:"${version}"`);
    },
  );
});
