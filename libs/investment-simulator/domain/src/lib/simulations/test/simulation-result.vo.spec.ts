import { CalendarDate, CalendarDateRange } from '@investflow/shared-domain';
import { CurveInterval } from '../../curves/curve-interval.vo';
import { EEconomicIndex } from '../../curves/economic-index.enum';
import { IndexValue } from '../../curves/index-value.vo';
import { ForecastStep } from '../../index-forecasts/forecast-step.vo';
import { ETitleType } from '../../offers/title-type.enum';
import {
  FoundPremises,
  SimulationReferences,
  SimulationResult,
} from '../simulation-result.vo';

describe('SimulationResult', () => {
  const CDB = {
    titleType: ETitleType.CDB,
    termsRevision: 3,
    maturityDate: CalendarDate.of('2030-01-02'),
  };
  const curve = {
    index: EEconomicIndex.CDI,
    intervals: [
      CurveInterval.create(
        CalendarDateRange.of(
          CalendarDate.of('2026-01-02'),
          CalendarDate.of('2026-12-23'),
        ),
        IndexValue.of('0.1365'),
      ),
    ],
    valuesRevision: 1,
  };
  const onCurve: SimulationReferences = {
    revision: 2,
    investmentDate: CalendarDate.of('2026-01-02'),
    curveId: 'curve',
    forecastId: null,
  };
  const found: FoundPremises = { offer: CDB, curve, forecast: null };
  const recorded = SimulationResult.inputFingerprintFor(onCurve, found);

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
    ['the curve values', {}, { curve: { ...curve, valuesRevision: 2 } }],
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

  const onAForecast = { ...onCurve, curveId: null, forecastId: 'forecast' };
  const forecast = { index: EEconomicIndex.CDI, steps: [] };

  it.each<[string, SimulationReferences, FoundPremises]>([
    ['the offer', onCurve, { ...found, offer: null }],
    ['the curve', onCurve, { ...found, curve: null }],
    ['the forecast', onAForecast, found],
    [
      'the published values of a forecast',
      onAForecast,
      { ...found, curve: null, forecast },
    ],
  ])('counts no premise without %s', (_, simulation, premises) => {
    expect(
      SimulationResult.inputFingerprintFor(simulation, premises).toString(),
    ).toBe('v1|simulation:2|offerTerms:null|curveValues:null|methodology:null');
  });

  // The CDI at 13.65% since 2 January 2026, or a month of the IPCA at 0.18%.
  const PUBLISHED = {
    [EEconomicIndex.CDI]: ['2026-01-02', '0.1365'],
    [EEconomicIndex.IPCA]: ['2025-10-01', '0.0018'],
  } as const;

  const onForecast = (
    index: keyof typeof PUBLISHED,
    maturityDate: string,
    publishedThrough: string,
    ...steps: readonly (readonly [string, string])[]
  ) => {
    const [start, value] = PUBLISHED[index];
    return SimulationResult.inputFingerprintFor(onAForecast, {
      offer: { ...CDB, maturityDate: CalendarDate.of(maturityDate) },
      curve: {
        index,
        intervals: [
          CurveInterval.create(
            CalendarDateRange.of(
              CalendarDate.of(start),
              CalendarDate.of(publishedThrough),
            ),
            IndexValue.of(value),
          ),
        ],
        valuesRevision: 1,
      },
      forecast: {
        index,
        steps: steps.map(([startDate, expected]) =>
          ForecastStep.of(CalendarDate.of(startDate), IndexValue.of(expected)),
        ),
      },
    }).toString();
  };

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
    // 1 August 2027 is a Sunday.
    expect(
      onForecast(
        EEconomicIndex.CDI,
        '2030-01-02',
        '2026-12-23',
        ['2027-08-01', '0.134'],
        ['2028-01-03', '0.12'],
      ),
    ).toBe(
      'v1|simulation:2|offerTerms:3|indexValues:"2026-01-02=0.1365,2027-08-02=0.134,2028-01-03=0.12"|methodology:"cdb-252-v1"',
    );
  });

  it.each([
    [EEconomicIndex.CDI, '2027-08-03', '2027-08-02=0.134'],
    [EEconomicIndex.CDI, '2027-08-02', null],
    // The variation of the month before, and of two months before.
    [EEconomicIndex.IPCA, '2027-09-15', '2027-08-01=0.134'],
    [EEconomicIndex.IPCA, '2027-09-10', null],
  ] as const)(
    'on a forecast of the %s, a title maturing on %s reads a change on 1 August as %s',
    (index, maturityDate, change) => {
      const text = onForecast(index, maturityDate, '2026-12-31', [
        '2027-08-01',
        '0.134',
      ]);

      expect(/,([^"]*)"/.exec(text)?.[1] ?? null).toBe(change);
    },
  );

  it('on a forecast, stays the same on a day that is published as expected', () => {
    const before = onForecast(EEconomicIndex.CDI, '2030-01-02', '2026-12-23', [
      '2027-08-05',
      '0.134',
    ]);

    expect(
      onForecast(EEconomicIndex.CDI, '2030-01-02', '2026-12-24', [
        '2027-08-05',
        '0.134',
      ]),
    ).toBe(before);
    expect(
      onForecast(EEconomicIndex.CDI, '2030-01-02', '2026-12-24', [
        '2027-08-05',
        '0.13',
      ]),
    ).not.toBe(before);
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
