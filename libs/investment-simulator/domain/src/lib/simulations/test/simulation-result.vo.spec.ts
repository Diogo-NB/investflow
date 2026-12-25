import { CalendarDate } from '@investflow/shared-domain';
import { ETitleType } from '../../offers/title-type.enum';
import {
  FoundPremises,
  SimulationReferences,
  SimulationResult,
} from '../simulation-result.vo';

describe('SimulationResult', () => {
  const CDB = { titleType: ETitleType.CDB, termsRevision: 3 };
  const curve = { valuesRevision: 1 };
  const forecast = { valuesRevision: 4 };
  const onCurve: SimulationReferences = {
    revision: 2,
    investmentDate: CalendarDate.of('2026-01-02'),
    curveId: 'curve',
    forecastId: null,
  };
  const found: FoundPremises = { offer: CDB, curve, forecast: null };
  const recorded = SimulationResult.inputFingerprintFor(onCurve, found);
  const onAForecast = { ...onCurve, curveId: null, forecastId: 'forecast' };

  it('has the same input fingerprint for the same premises', () => {
    expect(
      recorded.equals(
        SimulationResult.inputFingerprintFor({ ...onCurve }, { ...found }),
      ),
    ).toBe(true);
  });

  it.each<[string, Partial<SimulationReferences>, Partial<FoundPremises>]>([
    ['the simulation', { revision: 3 }, {}],
    ['the offer terms', {}, { offer: { ...CDB, termsRevision: 4 } }],
    ['the curve values', {}, { curve: { valuesRevision: 2 } }],
    [
      'the methodology of the title type',
      {},
      { offer: { ...CDB, titleType: ETitleType.LCA } },
    ],
  ])('has another input fingerprint after %s changed', (_, change, now) => {
    expect(
      recorded.equals(
        SimulationResult.inputFingerprintFor(
          { ...onCurve, ...change },
          { ...found, ...now },
        ),
      ),
    ).toBe(false);
  });

  it.each<[string, SimulationReferences, FoundPremises]>([
    ['the offer', onCurve, { ...found, offer: null }],
    ['the curve', onCurve, { ...found, curve: null }],
    ['the forecast', onAForecast, found],
  ])('counts no premise without %s', (_, simulation, premises) => {
    expect(
      SimulationResult.inputFingerprintFor(simulation, premises).toString(),
    ).toBe('v1|simulation:2|offerTerms:null|curveValues:null|methodology:null');
  });

  // Stored results compare against these texts, so changing one makes every
  // result outdated.
  it('keeps the text of the fingerprint', () => {
    expect(recorded.toString()).toBe(
      'v1|simulation:2|offerTerms:3|curveValues:1|methodology:"cdb-252-v1"',
    );
    expect(
      SimulationResult.inputFingerprintFor(
        { ...onCurve, curveId: null },
        { ...found, curve: null },
      ).toString(),
    ).toBe(
      'v1|simulation:2|offerTerms:3|curveValues:null|methodology:"cdb-252-v1"',
    );
    // Also with the curve of its index, as a calculation loads it.
    for (const published of [null, curve]) {
      expect(
        SimulationResult.inputFingerprintFor(onAForecast, {
          offer: CDB,
          curve: published,
          forecast,
        }).toString(),
      ).toBe(
        'v1|simulation:2|offerTerms:3|forecastValues:4|methodology:"cdb-252-v1"',
      );
    }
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
        { ...onCurve, investmentDate: CalendarDate.of(day) },
        { ...found, offer: { ...CDB, titleType } },
      );
      expect(fingerprint.toString()).toContain(`methodology:"${version}"`);
    },
  );
});
