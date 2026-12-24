import { treasuryOffer, workspace } from '../../../testing/simulator-fixtures';
import type { SimulationWorkspace } from '../../models/simulation.types';
import {
  describeAssumedValues,
  describePriceIndexUpdate,
  describeResultBasis,
  describeUserForecast,
  indexValuesAssumption,
} from '../result-basis';

describe('describeAssumedValues', () => {
  const lastIntervalEnd = '2026-11-30';

  it('says nothing when every value read is declared', () => {
    expect(
      describeAssumedValues({
        followsMarket: false,
        lastIntervalEnd,
        assumedValues: { forecast: null, heldFrom: null },
      }),
    ).toBeNull();
  });

  it('tells a held value from a market forecast', () => {
    expect(
      describeAssumedValues({
        followsMarket: false,
        lastIntervalEnd,
        assumedValues: { forecast: null, heldFrom: '2026-12-01' },
      }),
    ).toBe(
      'A curva tem valores até 30/11/2026; depois, o último valor é mantido.',
    );

    const forecast = {
      surveyDate: '2026-12-18',
      startDate: '2026-12-01',
      endDate: '2030-12-31',
    };
    expect(
      describeAssumedValues({
        followsMarket: false,
        lastIntervalEnd,
        assumedValues: { forecast, heldFrom: '2031-01-01' },
      }),
    ).toBe(
      'A curva tem valores até 30/11/2026; depois, o resultado usa a previsão do mercado de 18/12/2026, que pode não se confirmar. A partir de 01/01/2031, o último valor é mantido.',
    );
  });
});

it("tells the published values from the user's forecast", () => {
  const forecast = { id: 'f', name: 'Queda lenta', deleted: false };
  expect(describeUserForecast({ ...forecast, usedFrom: '2026-12-24' })).toBe(
    'Valores publicados até 23/12/2026; depois, o resultado usa a sua previsão “Queda lenta”.',
  );
  // It matured on published values alone.
  expect(describeUserForecast({ ...forecast, usedFrom: null })).toBeNull();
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

const forecast = {
  surveyDate: '2026-12-18',
  startDate: '2026-12-01',
  endDate: '2030-12-31',
};
const CDI: Partial<SimulationWorkspace> = {
  offer: {
    ...workspace.offer,
    remunerationTerms: { kind: 'CDI_PLUS', rate: '0.01' },
  },
  curve: workspace.curve && {
    ...workspace.curve,
    assumedValues: { forecast: null, heldFrom: '2029-01-01' },
  },
};
const IPCA: Partial<SimulationWorkspace> = {
  offer: {
    ...workspace.offer,
    remunerationTerms: { kind: 'IPCA_PLUS', rate: '0.06' },
  },
  curve: workspace.curve && {
    ...workspace.curve,
    assumedValues: { forecast, heldFrom: null },
  },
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
        curve: null,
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
    ['CDI changed to IPCA', outdated('INVALID', { ...IPCA, curve: CDI.curve })],
    ['IPCA changed to CDI', outdated('INVALID', { ...CDI, curve: IPCA.curve })],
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
  expect(indexValuesAssumption({ ...workspace, ...IPCA })).toBe(
    'MARKET_FORECAST',
  );
  expect(indexValuesAssumption({ ...workspace, ...CDI })).toBe('HELD_VALUE');
  const userForecast = {
    id: 'cdi-forecast',
    name: 'Queda lenta',
    deleted: false,
    usedFrom: '2026-12-24',
  };
  const onForecast = { ...workspace, curve: null, userForecast };
  expect(indexValuesAssumption(onForecast)).toBe('USER_FORECAST');
  expect(
    indexValuesAssumption({
      ...onForecast,
      userForecast: { ...userForecast, usedFrom: null },
    }),
  ).toBeNull();
  expect(indexValuesAssumption(workspace)).toBeNull();
  expect(indexValuesAssumption({ ...workspace, curve: null })).toBeNull();
});
