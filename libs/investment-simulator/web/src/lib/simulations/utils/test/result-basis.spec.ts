import { treasuryOffer, workspace } from '../../../testing/simulator-fixtures';
import type { SimulationWorkspace } from '../../models/simulation.types';
import {
  describeCurveValues,
  describePriceIndexUpdate,
  describeResultBasis,
  describeForecastValues,
  indexValuesAssumption,
} from '../result-basis';

const MARKET: NonNullable<SimulationWorkspace['forecast']> = {
  id: 'market',
  name: 'Do mercado',
  origin: 'SYSTEM',
  deleted: false,
  surveyDate: '2026-12-18',
  usedFrom: '2026-12-01',
  heldFrom: null,
};
const OWN: NonNullable<SimulationWorkspace['forecast']> = {
  ...MARKET,
  id: 'own',
  name: 'Queda lenta',
  origin: 'OWN',
  surveyDate: null,
};
// Before the first survey nothing is expected.
const UNSURVEYED = {
  ...MARKET,
  surveyDate: null,
  usedFrom: null,
  heldFrom: '2026-12-01',
};
const CURVE: NonNullable<SimulationWorkspace['curve']> = {
  id: 'curve',
  name: 'CDI 14,90%',
  deleted: false,
  lastIntervalEnd: '2026-11-30',
  heldFrom: '2026-12-01',
};

it.each([
  [
    'the market',
    MARKET,
    'Valores publicados até 30/11/2026; depois, o resultado usa a previsão do mercado de 18/12/2026, que pode não se confirmar.',
  ],
  [
    'the market past its survey',
    { ...MARKET, heldFrom: '2031-01-01' },
    'Valores publicados até 30/11/2026; depois, o resultado usa a previsão do mercado de 18/12/2026, que pode não se confirmar. A partir de 01/01/2031, o último valor é mantido.',
  ],
  [
    'the market without a survey',
    UNSURVEYED,
    'Valores publicados até 30/11/2026; depois, o último valor é mantido.',
  ],
  [
    "the user's forecast",
    OWN,
    'Valores publicados até 30/11/2026; depois, o resultado usa a sua previsão “Queda lenta”.',
  ],
  // It matured on published values alone.
  ['published values', { ...MARKET, usedFrom: null }, null],
])('says what a result on %s assumes', (_, forecast, text) => {
  expect(describeForecastValues(forecast)).toBe(text);
});

it('says from when a curve holds its last value', () => {
  expect(describeCurveValues(CURVE)).toBe(
    'A curva tem valores até 30/11/2026; depois, o último valor é mantido.',
  );
  expect(describeCurveValues({ ...CURVE, heldFrom: null })).toBeNull();
});

it('describes when a price index corrects the balance', () => {
  expect(
    describePriceIndexUpdate({
      index: 'IPCA',
      dayOfMonth: 15,
      indexLagMonths: 1,
    }),
  ).toBe('Corrigido todo dia 15 pelo IPCA do mês anterior');
  expect(
    describePriceIndexUpdate({
      index: 'IPCA',
      dayOfMonth: 10,
      indexLagMonths: 2,
    }),
  ).toContain('pelo IPCA de dois meses antes');
  expect(
    describePriceIndexUpdate({
      index: 'IPCA',
      dayOfMonth: 31,
      indexLagMonths: 1,
    }),
  ).toContain('todo dia 31, ou no último dia do mês mais curto,');
});

const CDI: Partial<SimulationWorkspace> = {
  offer: {
    ...workspace.offer,
    remunerationTerms: { kind: 'CDI_PLUS', rate: '0.01' },
  },
  curve: CURVE,
  forecast: null,
};
const IPCA: Partial<SimulationWorkspace> = {
  offer: {
    ...workspace.offer,
    remunerationTerms: { kind: 'IPCA_PLUS', rate: '0.06' },
  },
  forecast: MARKET,
  priceIndexUpdate: { index: 'IPCA', dayOfMonth: 15, indexLagMonths: 1 },
};
const outdated = (
  status: SimulationWorkspace['calculation']['status'],
  terms: Partial<SimulationWorkspace>,
): SimulationWorkspace => ({
  ...workspace,
  ...terms,
  calculation: { ...workspace.calculation, status },
  isSettled: false,
});

describe('describeResultBasis', () => {
  it('describes a current result by its terms', () => {
    const ipca = describeResultBasis({ ...workspace, ...IPCA });
    expect(ipca.notes).toEqual([
      expect.stringContaining('Corrigido todo dia 15 pelo IPCA'),
      expect.stringContaining('previsão do mercado'),
    ]);
    expect(ipca.annualReturnNote).toContain('Com o IPCA');

    const cdi = describeResultBasis({ ...workspace, ...CDI });
    expect(cdi.notes).toEqual([
      expect.stringContaining('o último valor é mantido'),
    ]);
    expect(cdi.annualReturnNote).toContain('valores do CDI');
  });

  it('explains the custody fee of a bond, and no other contract', () => {
    const notesOf = (exemptBalance: string) =>
      describeResultBasis({
        ...workspace,
        ...IPCA,
        forecast: null,
        offer: { ...workspace.offer, ...treasuryOffer },
        custodyFeeRule: { annualRate: '0.002', exemptBalance },
      }).notes;

    expect(notesOf('0')).toEqual([
      expect.stringContaining('0,2% ao ano de custódia sobre o saldo'),
      'Corrigido todo dia 15 pelo IPCA do mês anterior.',
    ]);
    expect(notesOf('10000')[0]).toContain('só sobre o que passa de');
  });

  it.each([
    // The curve is still the CDI's, which the new terms cannot use.
    [
      'CDI changed to IPCA',
      outdated('INVALID', { ...IPCA, curve: CURVE, forecast: null }),
    ],
    [
      'IPCA changed to CDI',
      outdated('INVALID', { ...CDI, curve: null, forecast: MARKET }),
    ],
    ['a recalculation that failed', outdated('FAILED', IPCA)],
    [
      'a change that added a custody fee',
      outdated('PENDING', {
        custodyFeeRule: { annualRate: '0.002', exemptBalance: '0' },
      }),
    ],
    ['a recalculation still to run', outdated('PENDING', IPCA)],
    ['a premise that has just changed', outdated('CALCULATED', IPCA)],
  ])('says nothing of a result from before %s', (_, simulation) => {
    expect(describeResultBasis(simulation)).toEqual({
      notes: [],
      annualReturnNote: null,
    });
    expect(indexValuesAssumption(simulation)).toBeNull();
  });
});

it('tells what a current result assumes after the published values', () => {
  const assumption = (
    values: Pick<SimulationWorkspace, 'curve' | 'forecast'>,
  ) => indexValuesAssumption({ ...workspace, ...values });

  expect(assumption({ curve: null, forecast: MARKET })).toBe('MARKET_FORECAST');
  expect(assumption({ curve: null, forecast: OWN })).toBe('FORECAST');
  expect(assumption({ curve: null, forecast: UNSURVEYED })).toBe('HELD_VALUE');
  expect(assumption({ curve: CURVE, forecast: null })).toBe('HELD_VALUE');
  expect(
    assumption({ curve: null, forecast: { ...OWN, usedFrom: null } }),
  ).toBeNull();
  // A fixed rate.
  expect(assumption({ curve: null, forecast: null })).toBeNull();
});
