import { EAppErrorCode } from '@investflow/shared-domain';
import { PrismaService } from '@investflow/shared-infrastructure';
import { Prisma } from '@prisma/client';
import { GetSimulationOptionsQueryHandler } from '../get-simulation-options.query-handler';

const VIEWER = 'viewer-id';

const date = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

function setup() {
  const curves = [
    {
      id: 'base',
      index: 'CDI',
      name: 'CDI Local',
      description: null,
      ownerId: null,
      revision: 1,
      intervals: [
        { startDate: date('2024-01-01'), endDate: date('2026-12-31') },
        { startDate: date('2027-01-01'), endDate: date('2028-12-31') },
      ],
      forecastSurveyDate: null,
      forecastIntervals: [],
    },
    {
      id: 'own',
      index: 'CDI',
      name: 'Minha CDI',
      description: 'Própria',
      ownerId: VIEWER,
      revision: 3,
      intervals: [
        { startDate: date('2026-01-01'), endDate: date('2026-01-31') },
        { startDate: date('2026-03-01'), endDate: date('2026-03-31') },
      ],
      forecastSurveyDate: date('2026-03-20'),
      forecastIntervals: [{ endDate: date('2030-12-31') }],
    },
  ];
  const offer = (id: string, titleType: string, remunerationType: string) => ({
    id,
    titleType,
    name: `Oferta ${id}`,
    issuerName: 'Banco Local',
    maturityDate: date('2028-12-31'),
    redemptionType: 'DAILY',
    remunerationType,
    rateValue: new Prisma.Decimal('1.10'),
    ownerId: id === 'lci' ? VIEWER : null,
    revision: 2,
  });
  const offers = [
    offer('cdb', 'CDB', 'CDI_PERCENTAGE'),
    offer('ipca', 'CDB', 'IPCA_PLUS'),
    offer('lci', 'LCI', 'PREFIXED'),
  ];
  const client = {
    curve: { findMany: vi.fn().mockResolvedValue(curves) },
    offer: { findMany: vi.fn().mockResolvedValue(offers) },
  };
  return {
    client,
    handler: new GetSimulationOptionsQueryHandler({
      client,
    } as unknown as PrismaService),
  };
}

describe('GetSimulationOptionsQueryHandler', () => {
  it('pairs each remuneration kind with its index and visible curves', async () => {
    const { handler } = setup();

    const { remunerations } = (await handler.execute({ viewerId: VIEWER }))
      .value;

    expect(remunerations).toEqual([
      { kind: 'PREFIXED', index: null, curves: [] },
      {
        kind: 'CDI_PERCENTAGE',
        index: 'CDI',
        curves: [
          {
            id: 'base',
            index: 'CDI',
            name: 'CDI Local',
            description: null,
            origin: 'SYSTEM',
            revision: 1,
            coverage: { startDate: '2024-01-01', endDate: '2028-12-31' },
            forecast: null,
          },
          {
            id: 'own',
            index: 'CDI',
            name: 'Minha CDI',
            description: 'Própria',
            origin: 'OWN',
            revision: 3,
            coverage: { startDate: '2026-01-01', endDate: '2026-03-31' },
            forecast: { surveyDate: '2026-03-20', endDate: '2030-12-31' },
          },
        ],
      },
      {
        kind: 'SELIC_PERCENTAGE',
        index: 'SELIC',
        curves: [],
      },
      {
        kind: 'CDI_PLUS',
        index: 'CDI',
        curves: [
          expect.objectContaining({ id: 'base' }),
          expect.objectContaining({ id: 'own' }),
        ],
      },
      {
        kind: 'SELIC_PLUS',
        index: 'SELIC',
        curves: [],
      },
      {
        kind: 'IPCA_PLUS',
        index: 'IPCA',
        curves: [],
      },
    ]);
  });

  it('lists visible offers', async () => {
    const { client, handler } = setup();

    const { offers } = (await handler.execute({ viewerId: VIEWER })).value;

    // A simulation's own terms are never offered for another simulation.
    expect(client.offer.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          deletedAt: null,
          scope: 'CATALOG',
          OR: [{ ownerId: null }, { ownerId: VIEWER }],
        },
      }),
    );
    expect(client.curve.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          deletedAt: null,
          OR: [{ ownerId: null }, { ownerId: VIEWER }],
        },
      }),
    );
    expect(offers.map((offer) => offer.id)).toEqual(['cdb', 'ipca', 'lci']);
    expect(offers.map((offer) => offer.origin)).toEqual([
      'SYSTEM',
      'SYSTEM',
      'OWN',
    ]);
    expect(offers[0]).toMatchObject({
      name: 'Oferta cdb',
      revision: 2,
      maturityDate: '2028-12-31',
      redemptionTerms: { kind: 'DAILY' },
      remunerationTerms: { kind: 'CDI_PERCENTAGE', rate: '1.1' },
    });
  });

  it('publishes the domain tax tables as plain data', async () => {
    const { taxRules, titleTypes } = (
      await setup().handler.execute({ viewerId: VIEWER })
    ).value;

    const flat = {
      kind: 'FLAT_FROM_INVESTMENT_DATE',
      rate: '0.05',
      taxedFromInvestmentDate: '2027-01-01',
    };
    expect(titleTypes).toEqual([
      {
        titleType: 'CDB',
        incomeTax: { kind: 'REGRESSIVE' },
        minimumTermMonths: null,
        minimumTermMonthsWithPriceIndex: 12,
      },
      {
        titleType: 'LCI',
        incomeTax: flat,
        minimumTermMonths: 6,
        minimumTermMonthsWithPriceIndex: 36,
      },
      {
        titleType: 'LCA',
        incomeTax: flat,
        minimumTermMonths: 6,
        minimumTermMonthsWithPriceIndex: 12,
      },
    ]);

    expect(taxRules.iof.exemptFromCalendarDays).toBe(30);
    expect(taxRules.iof.dailyRates).toHaveLength(29);
    expect(taxRules.iof.dailyRates[9]).toEqual({
      calendarDay: 10,
      rate: '0.66',
    });
    expect(taxRules.incomeTax.brackets).toEqual([
      { fromCalendarDays: 1, upToCalendarDays: 180, rate: '0.225' },
      { fromCalendarDays: 181, upToCalendarDays: 360, rate: '0.2' },
      { fromCalendarDays: 361, upToCalendarDays: 720, rate: '0.175' },
      { fromCalendarDays: 721, upToCalendarDays: null, rate: '0.15' },
    ]);
  });

  it('maps read failures to a query error', async () => {
    const { client, handler } = setup();
    client.curve.findMany.mockRejectedValue(new Error('database'));

    expect((await handler.execute({ viewerId: VIEWER })).error.code).toBe(
      EAppErrorCode.SIMULATION_WORKSPACE_QUERY_FAILED,
    );
  });
});
