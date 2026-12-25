import { SimulationResultValidityReader } from '@investflow/investment-simulator-application';
import {
  ESimulationCalculationStatus,
  ETitleType,
  SimulationResult,
  SimulationResultValidity,
} from '@investflow/investment-simulator-domain';
import { Clock } from '@investflow/shared-application';
import { CalendarDate, EAppErrorCode, Result } from '@investflow/shared-domain';
import { PrismaService } from '@investflow/shared-infrastructure';
import { Prisma } from '@prisma/client';
import { PrismaSimulationAssumptionsReader } from '../../../simulations/persistence/prisma-simulation-assumptions-reader';
import { GetSimulationWorkspaceQueryHandler } from '../get-simulation-workspace.query-handler';

const date = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

const fingerprint = (simulationRevision: number) =>
  SimulationResult.inputFingerprintFor(
    {
      revision: simulationRevision,
      investmentDate: CalendarDate.of('2026-01-02'),
      curveId: null,
      forecastId: null,
    },
    {
      offer: {
        titleType: ETitleType.CDB,
        termsRevision: 3,
        maturityDate: CalendarDate.of('2030-01-02'),
      },
      curve: null,
      forecast: null,
    },
  );

const settled = SimulationResultValidity.create({
  calculationStatus: ESimulationCalculationStatus.CALCULATED,
  currentInputFingerprint: fingerprint(2),
  resultInputFingerprint: fingerprint(2),
});

function result(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    calculatedAt: new Date('2026-10-10T12:00:00.000Z'),
    investmentDate: date('2026-01-02'),
    maturityDate: date('2026-03-02'),
    principal: new Prisma.Decimal('1000.50'),
    grossBalance: new Prisma.Decimal('1001.000000000000000001'),
    grossEarnings: new Prisma.Decimal('0.500000000000000001'),
    iof: new Prisma.Decimal('0'),
    incomeTax: new Prisma.Decimal('0.1125'),
    totalTaxes: new Prisma.Decimal('0.1125'),
    custodyFee: new Prisma.Decimal('0'),
    netBalance: new Prisma.Decimal('1000.887500000000000001'),
    holdingPeriodCalendarDays: 59,
    taxableEarnings: new Prisma.Decimal('0.500000000000000001'),
    incomeTaxBase: new Prisma.Decimal('0.500000000000000001'),
    iofRate: null,
    incomeTaxRate: new Prisma.Decimal('0.225'),
    businessDays: 40,
    netAnnualReturn: new Prisma.Decimal('0.0044'),
    netMonthlyReturn: new Prisma.Decimal('0.00036'),
    netPeriodReturn: new Prisma.Decimal('0.0003875'),
    grossAnnualReturn: new Prisma.Decimal('0.00565'),
    grossMonthlyReturn: new Prisma.Decimal('0.00047'),
    grossPeriodReturn: new Prisma.Decimal('0.0004998'),
    ...overrides,
  };
}

// The validity is null when the reader leaves the simulation out.
function setup(
  record: unknown,
  {
    today = '2026-02-27',
    // The curve of published values that a forecast is read after.
    published = [] as { index: string; intervals: { endDate: Date }[] }[],
    validity = settled as SimulationResultValidity | null,
  } = {},
) {
  const findFirst = vi.fn().mockResolvedValue(record);
  const prisma = {
    client: {
      simulation: { findFirst, findMany: async () => (record ? [record] : []) },
      curve: { findMany: async () => published },
    },
  } as unknown as PrismaService;
  const clock = { today: () => CalendarDate.of(today) } as Clock;
  const validities: SimulationResultValidityReader = {
    findOwned: async (_, ids) =>
      Result.ok(new Map(validity ? ids.map((id) => [id, validity]) : [])),
  };
  const handler = new GetSimulationWorkspaceQueryHandler(
    prisma,
    clock,
    validities,
    // The record holds every field both this reader and the screen select.
    new PrismaSimulationAssumptionsReader(prisma),
  );
  return (simulationId = 'simulation-id') =>
    handler.execute({ ownerId: 'owner-id', simulationId });
}

function workspace(
  overrides: {
    result?: unknown;
    offer?: Partial<Record<string, unknown>>;
    curve?: Partial<Record<string, unknown>>;
    forecast?: Partial<Record<string, unknown>>;
    calculation?: Partial<Record<string, unknown>>;
  } = {},
) {
  return {
    id: 'simulation-id',
    revision: 2,
    principal: new Prisma.Decimal('1000.50'),
    investmentDate: date('2026-01-02'),
    curveId: overrides.forecast ? null : 'curve-id',
    forecastId: overrides.forecast ? 'forecast-id' : null,
    forecast: overrides.forecast
      ? {
          id: 'forecast-id',
          index: 'CDI',
          ownerId: null,
          name: 'Do mercado',
          surveyDate: null,
          surveyEndDate: null,
          deletedAt: null,
          ...overrides.forecast,
        }
      : null,
    offer: {
      id: 'offer-id',
      titleType: 'CDB',
      name: 'CDB 110% CDI',
      issuerName: null,
      maturityDate: date('2026-03-02'),
      redemptionType: 'AT_MATURITY',
      remunerationType: 'CDI_PERCENTAGE',
      rateValue: new Prisma.Decimal('1.10'),
      ownerId: 'owner-id',
      revision: 3,
      deletedAt: null,
      ...overrides.offer,
    },
    curve: overrides.forecast
      ? null
      : {
          id: 'curve-id',
          index: 'CDI',
          name: 'CDI base',
          deletedAt: null,
          intervals: [{ endDate: date('2026-02-02') }],
          ...overrides.curve,
        },
    calculation: {
      status: 'CALCULATED',
      changedAt: new Date('2026-10-10T12:00:00.000Z'),
      causeKind: 'SIMULATION_EDITED',
      reasonCode: null,
      reasonMetadata: null,
      ...overrides.calculation,
    },
    result: overrides.result === undefined ? result() : overrides.result,
  };
}

describe('GetSimulationWorkspaceQueryHandler', () => {
  it('reports why a calculation cannot run with its details', async () => {
    const output = await setup(
      workspace({
        calculation: {
          status: 'INVALID',
          causeKind: 'CREATED',
          reasonCode: 'INVESTMENT_CURVE_COVERAGE_MISSING',
          reasonMetadata: {
            missingRanges: [{ start: '2026-02-02', end: '2026-02-27' }],
          },
        },
      }),
    )();

    expect(output.value.calculation).toEqual({
      status: 'INVALID',
      changedAt: '2026-10-10T12:00:00.000Z',
      cause: { kind: 'CREATED' },
      reason: {
        code: 'INVESTMENT_CURVE_COVERAGE_MISSING',
        metadata: {
          missingRanges: [{ start: '2026-02-02', end: '2026-02-27' }],
        },
      },
    });
  });

  it('renders the simulation, its premises and result as plain read data', async () => {
    const output = await setup(workspace())();

    expect(output.value.simulation).toEqual({
      id: 'simulation-id',
      revision: 2,
      investment: {
        principal: '1000.5',
        investmentDate: '2026-01-02',
        curveId: 'curve-id',
        forecastId: null,
      },
    });
    expect(output.value.offer).toEqual({
      id: 'offer-id',
      titleType: 'CDB',
      name: 'CDB 110% CDI',
      issuerName: null,
      maturityDate: '2026-03-02',
      redemptionTerms: { kind: 'AT_MATURITY' },
      remunerationTerms: { kind: 'CDI_PERCENTAGE', rate: '1.1' },
      origin: 'OWN',
      revision: 3,
      deleted: false,
    });
    expect(output.value.curve).toEqual({
      id: 'curve-id',
      name: 'CDI base',
      deleted: false,
      lastIntervalEnd: '2026-02-02',
      heldFrom: '2026-02-03',
    });
    expect(output.value.forecast).toBeNull();
    expect(output.value.priceIndexUpdate).toBeNull();
    expect(output.value.custodyFeeRule).toBeNull();
    expect(output.value.calculation).toEqual({
      status: 'CALCULATED',
      changedAt: '2026-10-10T12:00:00.000Z',
      cause: { kind: 'SIMULATION_EDITED' },
      reason: null,
    });
    expect(output.value.isSettled).toBe(true);
    expect(output.value.result).toEqual({
      calculatedAt: '2026-10-10T12:00:00.000Z',
      principal: '1000.5',
      term: {
        investmentDate: '2026-01-02',
        maturityDate: '2026-03-02',
        paymentDate: '2026-03-02',
        businessDays: 40,
        calendarDays: 59,
      },
      gross: {
        finalBalance: '1001.000000000000000001',
        earnings: '0.500000000000000001',
        rateOfReturn: {
          forPeriod: '0.0004998',
          annual: '0.00565',
          monthly: '0.00047',
        },
      },
      net: {
        finalBalance: '1000.887500000000000001',
        earnings: '0.387500000000000001',
        rateOfReturn: {
          forPeriod: '0.0003875',
          annual: '0.0044',
          monthly: '0.00036',
        },
      },
      taxes: {
        iof: {
          base: '0.500000000000000001',
          rate: null,
          amount: '0',
          formula: 'Isento: prazo de 30 dias ou mais',
        },
        incomeTax: {
          base: '0.500000000000000001',
          rate: '0.225',
          amount: '0.1125',
          formula: 'R$\u00a00,50 × 22,5% = R$\u00a00,11',
        },
        total: '0.1125',
      },
      custodyFee: '0',
    });
  });

  it('says when a Tesouro that matures on a holiday is paid, and its fee', async () => {
    const { value } = await setup(
      workspace({
        offer: {
          titleType: 'TREASURY_BOND',
          remunerationType: 'SELIC_PLUS',
        },
        result: result({
          investmentDate: date('2025-12-03'),
          maturityDate: date('2026-01-01'),
          // Until the payment.
          holdingPeriodCalendarDays: 30,
          custodyFee: new Prisma.Decimal('1.5934'),
        }),
      }),
    )();

    expect(value.result?.term).toMatchObject({
      maturityDate: '2026-01-01',
      paymentDate: '2026-01-02',
    });
    expect(value.result?.custodyFee).toBe('1.5934');
    expect(value.custodyFeeRule).toEqual({
      annualRate: '0.002',
      exemptBalance: '10000',
    });
  });

  it('says when the IPCA corrects the balance and from when values are assumed', async () => {
    const { value } = await setup(
      workspace({
        offer: {
          remunerationType: 'IPCA_PLUS',
          rateValue: new Prisma.Decimal('0.06'),
          maturityDate: date('2032-03-10'),
        },
        forecast: {
          index: 'IPCA',
          surveyDate: date('2026-12-18'),
          surveyEndDate: date('2030-12-31'),
        },
      }),
      {
        published: [
          { index: 'IPCA', intervals: [{ endDate: date('2026-11-30') }] },
        ],
      },
    )();

    expect(value.priceIndexUpdate).toEqual({
      index: 'IPCA',
      dayOfMonth: 10,
      indexLagMonths: 2,
    });
    expect(value.curve).toBeNull();
    expect(value.forecast).toEqual({
      id: 'forecast-id',
      name: 'Do mercado',
      origin: 'SYSTEM',
      deleted: false,
      surveyDate: '2026-12-18',
      usedFrom: '2026-12-01',
      heldFrom: '2031-01-01',
    });
  });

  it('says from which date the forecast of the user is read', async () => {
    const record = workspace({
      forecast: { ownerId: 'owner-id', name: 'Queda lenta' },
    });
    const readWith = async (publishedThrough: string) =>
      (
        await setup(record, {
          published: [
            { index: 'CDI', intervals: [{ endDate: date(publishedThrough) }] },
          ],
        })()
      ).value;

    const value = await readWith('2026-02-02');
    expect(value.simulation.investment).toMatchObject({
      curveId: null,
      forecastId: 'forecast-id',
    });
    expect(value.forecast).toEqual({
      id: 'forecast-id',
      name: 'Queda lenta',
      origin: 'OWN',
      deleted: false,
      surveyDate: null,
      usedFrom: '2026-02-03',
      heldFrom: null,
    });

    expect((await readWith('2026-03-31')).forecast?.usedFrom).toBeNull();
  });

  it.each([
    [
      '2026-02-27',
      { phase: 'RUNNING', calendarDays: 3, years: 0, months: 0, days: 3 },
    ],
    [
      '2025-12-31',
      { phase: 'NOT_STARTED', calendarDays: 59, years: 0, months: 2, days: 0 },
    ],
    [
      '2026-03-02',
      { phase: 'RUNNING', calendarDays: 0, years: 0, months: 0, days: 0 },
    ],
    [
      '2026-03-03',
      { phase: 'MATURED', calendarDays: 0, years: 0, months: 0, days: 0 },
    ],
  ])(
    'computes the remaining term on %s from the current dates',
    async (today, expected) => {
      const output = await setup(
        workspace({ result: null, calculation: { status: 'PENDING' } }),
        { today },
      )();

      expect(output.value.remainingTerm).toEqual(expected);
    },
  );

  it('has no remaining term without an offer', async () => {
    const output = await setup(
      workspace({ offer: { deletedAt: new Date() } }),
    )();

    expect(output.value.remainingTerm).toBeNull();
  });

  it('takes whether the result is settled from its validity', async () => {
    const output = await setup(workspace(), {
      validity: SimulationResultValidity.create({
        calculationStatus: ESimulationCalculationStatus.CALCULATED,
        currentInputFingerprint: fingerprint(3),
        resultInputFingerprint: fingerprint(2),
      }),
    })();

    expect(output.value.isSettled).toBe(false);
    expect(output.value.result).not.toBeNull();
  });

  it('reports deleted premises and a missing result', async () => {
    const output = await setup(
      workspace({
        result: null,
        offer: { deletedAt: new Date() },
        curve: { deletedAt: new Date() },
      }),
    )();

    expect(output.value.offer.deleted).toBe(true);
    expect(output.value.curve?.deleted).toBe(true);
    expect(output.value.result).toBeNull();
  });

  it('writes a charged IOF with its recorded base, rate and amount', async () => {
    const output = await setup(
      workspace({
        result: result({
          taxableEarnings: new Prisma.Decimal('100'),
          iofRate: new Prisma.Decimal('0.66'),
          iof: new Prisma.Decimal('66'),
        }),
      }),
    )();

    expect(output.value.result?.taxes.iof.formula).toBe(
      'R$\u00a0100,00 × 66% = R$\u00a066,00',
    );
  });

  it('explains an LCI income tax exemption', async () => {
    const output = await setup(
      workspace({
        offer: { titleType: 'LCI' },
        result: result({
          incomeTaxRate: null,
          incomeTax: new Prisma.Decimal('0'),
        }),
      }),
    )();

    expect(output.value.result?.taxes.incomeTax).toMatchObject({
      rate: null,
      amount: '0',
      formula: 'Isento: regra de LCI e LCA anterior a 01/01/2027',
    });
  });

  it('writes the flat income tax of a taxed LCI', async () => {
    const output = await setup(
      workspace({
        offer: { titleType: 'LCI' },
        result: result({
          incomeTaxBase: new Prisma.Decimal('100'),
          incomeTaxRate: new Prisma.Decimal('0.05'),
          incomeTax: new Prisma.Decimal('5'),
        }),
      }),
    )();

    expect(output.value.result?.taxes.incomeTax.formula).toBe(
      'R$\u00a0100,00 × 5% = R$\u00a05,00',
    );
  });

  it('reports a missing simulation', async () => {
    const result = await setup(workspace(), { validity: null })('gone');

    expect(result.error.code).toBe(EAppErrorCode.SIMULATION_NOT_FOUND);
  });

  it('reports a simulation deleted after its validity was read', async () => {
    const result = await setup(null)('gone');

    expect(result.error.code).toBe(EAppErrorCode.SIMULATION_NOT_FOUND);
  });
});
